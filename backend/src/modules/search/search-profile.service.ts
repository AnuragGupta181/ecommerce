import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { tryCache } from "../../infra/cache/cache.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { logger } from "../../infra/logging/logger.js";
import { generateJson } from "../../integrations/ai/ai.js";
import { aiEnabled } from "../../integrations/ai/ai-config.js";
import { inBackground } from "../../integrations/notify/index.js";
import { sha256 } from "../../shared/utils/crypto.js";
import { indexProduct } from "./search-index.service.js";
import { tagPrompt, type TagSource } from "./search-tags.prompt.js";
import { generatedTagsSchema, TAG_BUCKETS, type TagSet } from "./search-tags.schema.js";

/** A FAILED product is retried automatically this many times, then only on Regenerate or --force. */
export const MAX_TAG_ATTEMPTS = 5;
const DESCRIPTION_CHARS = 400;
/** Longer than one generation takes (chain timeouts included), so two saves never pay twice. */
const TAG_LOCK_SECONDS = 120;

export const emptyTags = (): TagSet => ({ tagsEn: [], tagsHi: [], tagsHinglish: [], tagsLocal: [], synonyms: [], misspellings: [] });

export async function loadTagSource(db: Db, productId: string): Promise<TagSource | null> {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      name: true,
      description: true,
      highlights: true,
      tags: true,
      brand: { select: { name: true } },
      category: { select: { name: true, parent: { select: { name: true } } } },
      variants: { where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { label: true } },
    },
  });
  if (!product) return null;
  return {
    name: product.name,
    brand: product.brand?.name ?? null,
    categories: [product.category.parent?.name, product.category.name].filter((name): name is string => !!name),
    description: product.description.slice(0, DESCRIPTION_CHARS),
    highlights: product.highlights,
    variants: product.variants.map((variant) => variant.label).filter((label) => label !== "Default"),
    tags: product.tags,
  };
}

export const hashTagSource = (source: TagSource) => sha256(JSON.stringify(source)).slice(0, 32);

/**
 * Runs inside the product save transaction. Marks the profile PENDING only when a field the tags
 * come from changed, so a price or stock edit never costs an AI call. Returns whether tags are due.
 */
export async function syncSearchProfile(db: Db, productId: string): Promise<boolean> {
  const source = await loadTagSource(db, productId);
  if (!source) return false;
  const hash = hashTagSource(source);
  const profile = await db.productSearchProfile.findUnique({ where: { productId }, select: { status: true, sourceHash: true } });
  if (!profile) {
    await db.productSearchProfile.create({ data: { productId } });
    return true;
  }
  if (profile.status === "READY" && profile.sourceHash === hash) return false;
  await db.productSearchProfile.update({ where: { productId }, data: { status: "PENDING", attempts: 0, lastError: null } });
  return true;
}

/** After commit: tag now, off the response path. The daily cron picks up anything this misses. */
export function queueSearchTags(productId: string) {
  if (!aiEnabled("tags")) return;
  inBackground(() => generateSearchTags(productId));
}

/** `busy`: another instance is tagging this product right now. */
export type TagOutcome = "tagged" | "unchanged" | "missing" | "failed" | "busy";

/** Generates tags for one product. Buckets in `lockedBuckets` keep their hand-edited values. */
export async function generateSearchTags(productId: string, options: { force?: boolean } = {}): Promise<TagOutcome> {
  const [source, profile] = await Promise.all([
    loadTagSource(prisma, productId),
    prisma.productSearchProfile.findUnique({ where: { productId } }),
  ]);
  if (!source) return "missing";
  const hash = hashTagSource(source);
  if (!options.force && profile?.status === "READY" && profile.sourceHash === hash) return "unchanged";
  // Without Redis the lock is skipped: a rare double generation costs tokens, not correctness.
  const lockKey = cacheKeys.searchTagLock(productId);
  if (!(await tryCache("tag-lock", (kv) => kv.setIfAbsent(lockKey, 1, TAG_LOCK_SECONDS), true))) return "busy";

  try {
    const result = await generateJson("tags", generatedTagsSchema, tagPrompt(source));
    const locked = new Set(profile?.lockedBuckets ?? []);
    const tags = Object.fromEntries(TAG_BUCKETS.map((bucket) => [bucket, locked.has(bucket) && profile ? profile[bucket] : result.data[bucket]])) as TagSet;
    const data = { ...tags, status: "READY" as const, attempts: 0, lastError: null, sourceHash: hash, provider: result.provider, model: result.model, generatedAt: new Date() };
    await prisma.productSearchProfile.upsert({ where: { productId }, create: { productId, ...data }, update: data });
    // New tags mean a new vector. Index trouble never fails tagging: the nightly reindex catches up.
    await indexProduct(productId, { embed: true }).catch((error: unknown) => logger.warn({ productId, err: error }, "Indexing after tagging failed"));
    return "tagged";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn({ productId, err: message }, "Search tag generation failed");
    await prisma.productSearchProfile.upsert({
      where: { productId },
      create: { productId, status: "FAILED", attempts: 1, lastError: message.slice(0, 300) },
      update: { status: "FAILED", attempts: { increment: 1 }, lastError: message.slice(0, 300) },
    });
    return "failed";
  } finally {
    await tryCache("tag-unlock", (kv) => kv.del(lockKey), undefined);
  }
}

/** Products created before search tags existed, or by the seed, get a PENDING profile. */
export async function ensureSearchProfiles(): Promise<number> {
  const missing = await prisma.product.findMany({ where: { searchProfile: null }, select: { id: true } });
  if (missing.length === 0) return 0;
  const { count } = await prisma.productSearchProfile.createMany({ data: missing.map(({ id }) => ({ productId: id })), skipDuplicates: true });
  return count;
}

// A type alias, not an interface, so the daily cron can store it as Prisma JSON.
export type TagBatchResult = {
  tagged: number;
  unchanged: number;
  failed: number;
  /** Set when the run stopped early because every provider was failing. */
  stopped?: string;
};

/**
 * Tags PENDING products and FAILED ones still under the retry cap, oldest first. Stops at the first
 * failure of a whole wave, because that means every provider is out (rate limits reset later).
 * `force` re-tags READY products too (after a prompt or model change).
 */
export async function tagBatch(options: { limit: number; concurrency?: number; force?: boolean; afterId?: string }): Promise<TagBatchResult & { lastId?: string }> {
  const rows = await prisma.productSearchProfile.findMany({
    where: options.force
      ? { productId: options.afterId ? { gt: options.afterId } : undefined }
      : { OR: [{ status: "PENDING" }, { status: "FAILED", attempts: { lt: MAX_TAG_ATTEMPTS } }] },
    orderBy: options.force ? { productId: "asc" } : { updatedAt: "asc" },
    take: options.limit,
    select: { productId: true },
  });
  const result: TagBatchResult & { lastId?: string } = { tagged: 0, unchanged: 0, failed: 0 };
  const concurrency = options.concurrency ?? 3;
  for (let start = 0; start < rows.length; start += concurrency) {
    const wave = rows.slice(start, start + concurrency);
    const outcomes = await Promise.all(wave.map((row) => generateSearchTags(row.productId, { force: options.force })));
    for (const outcome of outcomes) {
      if (outcome === "tagged") result.tagged += 1;
      else if (outcome === "failed") result.failed += 1;
      else result.unchanged += 1;
    }
    result.lastId = wave.at(-1)?.productId;
    if (outcomes.every((outcome) => outcome === "failed")) {
      result.stopped = "every AI provider failed; try again later";
      break;
    }
  }
  return result;
}

/** Daily cron part: a small batch so the job stays inside the function time limit. */
export async function retrySearchTags(): Promise<TagBatchResult | "ai off"> {
  if (!aiEnabled("tags")) return "ai off";
  await ensureSearchProfiles();
  const { lastId: _lastId, ...result } = await tagBatch({ limit: 15 });
  return result;
}

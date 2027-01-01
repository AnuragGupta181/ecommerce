import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { bumpVersion } from "../../infra/cache/cached.js";
import { tryCache } from "../../infra/cache/cache.js";
import { prisma } from "../../infra/db/prisma.js";
import { logger } from "../../infra/logging/logger.js";
import { embed } from "../../integrations/ai/ai.js";
import { aiConfig, aiEnabled } from "../../integrations/ai/ai-config.js";
import { inBackground } from "../../integrations/notify/index.js";
import { requireSearchIndex, searchIndexEnabled, trySearchIndex } from "../../integrations/search/search-index.js";
import type { ProductDoc } from "../../integrations/search/search-index.port.js";
import { AppError } from "../../shared/errors/app-error.js";
import { romanVariants } from "./roman-variants.js";
import { searchProductIdsInPostgres } from "./search-postgres.service.js";
import { sha256 } from "../../shared/utils/crypto.js";

/** How many ranked ids a search asks for; Postgres then filters (location, stock) and pages them. */
export const SEARCH_ID_LIMIT = 250;
/** Without the index a broad word ("oil") must still reach products far down the list. */
const POSTGRES_ID_LIMIT = 2_000;
/** Shorter queries are still being typed: keyword + typo search only, no embedding call. */
const SEMANTIC_MIN_CHARS = 4;
const QUERY_EMBED_TIMEOUT_MS = 1_500;
/**
 * The vector is a safety net, not the main ranking: on this catalog BGE-M3 adds little once tags
 * exist and costs ~1 s per uncached query. So it runs only when keywords find fewer hits than this.
 */
const SEMANTIC_BELOW_HITS = 3;
const REINDEX_BATCH = 100;
/** Shoppers repeat the same few queries; a cached vector turns a ~1 s call into one Redis read. */
const QUERY_EMBED_TTL_SECONDS = 7 * 24 * 3600;

const docSelect = {
  id: true,
  name: true,
  tags: true,
  isActive: true,
  isFeatured: true,
  createdByVendorId: true,
  soldCount: true,
  ratingAvg: true,
  minPrice: true,
  discountPercent: true,
  createdAt: true,
  brandId: true,
  categoryId: true,
  brand: { select: { name: true } },
  category: { select: { name: true, parentId: true, parent: { select: { name: true } } } },
  variants: { where: { isActive: true }, select: { sku: true, barcode: true } },
  searchProfile: { select: { tagsEn: true, tagsHi: true, tagsHinglish: true, tagsLocal: true, synonyms: true, misspellings: true } },
} as const;

type DocRow = NonNullable<Awaited<ReturnType<typeof loadRows>>>[number];

function loadRows(where: { id?: string | { in: string[] } | { gt: string } }, take?: number) {
  return prisma.product.findMany({ where, select: docSelect, orderBy: { id: "asc" }, take });
}

function toDoc(row: DocRow): Omit<ProductDoc, "embedding"> {
  const profile = row.searchProfile;
  return {
    id: row.id,
    name: row.name,
    ...(row.brand ? { brand: row.brand.name, brandId: row.brandId ?? undefined } : {}),
    categories: [row.category.parent?.name, row.category.name].filter((name): name is string => !!name),
    categoryIds: [row.category.parentId, row.categoryId].filter((id): id is string => !!id),
    tagsEn: profile?.tagsEn ?? [],
    tagsHi: profile?.tagsHi ?? [],
    // A spelling variant ranks like the tag it came from, above real misspellings.
    tagsHinglish: [...new Set([...(profile?.tagsHinglish ?? []), ...romanVariants([...(profile?.tagsHinglish ?? []), ...(profile?.tagsLocal ?? [])])])],
    tagsLocal: profile?.tagsLocal ?? [],
    synonyms: profile?.synonyms ?? [],
    misspellings: profile?.misspellings ?? [],
    shopTags: row.tags,
    skus: row.variants.map((variant) => variant.sku),
    barcodes: row.variants.map((variant) => variant.barcode).filter((code): code is string => !!code),
    isActive: row.isActive,
    isFeatured: row.isFeatured,
    ...(row.createdByVendorId ? { createdByVendorId: row.createdByVendorId } : {}),
    soldCount: row.soldCount,
    ratingAvg: row.ratingAvg,
    minPrice: row.minPrice,
    discountPercent: row.discountPercent,
    createdAt: Math.floor(row.createdAt.getTime() / 1000),
  };
}

/** What the product vector is made of: names in every language, not misspellings (they add noise). */
export function embeddingText(doc: Omit<ProductDoc, "embedding">): string {
  return [doc.name, doc.brand, doc.categories.join(" "), ...doc.tagsEn, ...doc.tagsHinglish, ...doc.tagsHi, ...doc.tagsLocal, ...doc.synonyms]
    .filter(Boolean)
    .join(", ")
    .slice(0, 2_000);
}

/** Suggestion caches are keyed by this version, so they drop the moment the index changes. */
const indexChanged = () => bumpVersion("search");

async function withEmbeddings(docs: Omit<ProductDoc, "embedding">[]): Promise<ProductDoc[]> {
  if (!aiEnabled("embed") || docs.length === 0) return docs;
  const vectors = await embed(docs.map(embeddingText), { timeoutMs: 30_000 });
  return docs.map((doc, i) => ({ ...doc, embedding: vectors.data[i] }));
}

/**
 * Pushes one product to the index. `embed` re-computes the vector (tags changed); without it the
 * stored vector is kept, which is all a price, stock or visibility change needs.
 */
export async function indexProduct(productId: string, options: { embed?: boolean } = {}) {
  const [row] = await loadRows({ id: productId });
  if (!row) {
    await trySearchIndex("remove", (index) => index.remove(productId), undefined);
    await indexChanged();
    return;
  }
  const doc = toDoc(row);
  if (options.embed) {
    try {
      const [full] = await withEmbeddings([doc]);
      if (full) {
        await trySearchIndex("upsert", (index) => index.upsert([full]), undefined);
        await indexChanged();
        return;
      }
    } catch (error) {
      // Keyword search still works without a fresh vector; the nightly reindex embeds it again.
      logger.warn({ productId, err: error instanceof Error ? error.message : error }, "Product embedding failed");
    }
  }
  await trySearchIndex("patch", (index) => index.patch([doc]), undefined);
  await indexChanged();
}

/** After commit, off the response path. */
export function queueIndexProduct(productId: string, options: { embed?: boolean } = {}) {
  // Without an index Postgres is searched live; only the cached suggestions have to be dropped.
  inBackground(() => (searchIndexEnabled() ? indexProduct(productId, options) : indexChanged()));
}

async function* reindexBatches(): AsyncGenerator<ProductDoc[]> {
  let afterId: string | undefined;
  for (;;) {
    const rows = await loadRows(afterId ? { id: { gt: afterId } } : {}, REINDEX_BATCH);
    if (rows.length === 0) return;
    yield withEmbeddings(rows.map(toDoc));
    afterId = rows.at(-1)?.id;
  }
}

/**
 * Rebuilds the whole index into a new collection and swaps the alias, so search never sees a half
 * index. Embeds every product (BGE-M3 is cheap); if embedding fails the old index stays live.
 */
export async function reindexAll() {
  const index = requireSearchIndex();
  if (!index) throw AppError.serviceUnavailable("Search index is not configured (TYPESENSE_URL)");
  const startedAt = Date.now();
  const result = await index.rebuild(reindexBatches());
  await indexChanged();
  logger.info({ ...result, ms: Date.now() - startedAt }, "Search index rebuilt");
  return { ...result, ms: Date.now() - startedAt };
}

/** Daily cron part; "off" when no index is configured. */
export async function nightlyReindex() {
  return searchIndexEnabled() ? reindexAll() : "off";
}

async function queryVector(q: string): Promise<number[] | undefined> {
  if (q.length < SEMANTIC_MIN_CHARS || !aiEnabled("embed")) return undefined;
  // Keyed by the first model in the chain: a fallback model's vector lives in another space, so it is not cached.
  const model = aiConfig().chains.embed[0]?.embedModel ?? "";
  const key = cacheKeys.queryEmbedding(model, sha256(q.trim().toLowerCase()).slice(0, 32));
  const hit = await tryCache("emb-get", (kv) => kv.get<number[]>(key), null);
  if (hit) return hit;
  try {
    const result = await embed([q], { timeoutMs: QUERY_EMBED_TIMEOUT_MS });
    const vector = result.data[0];
    if (vector && result.model === model) await tryCache("emb-set", (kv) => kv.set(key, vector, QUERY_EMBED_TTL_SECONDS), undefined);
    return vector;
  } catch (error) {
    logger.warn({ err: error instanceof Error ? error.message : error }, "Query embedding failed, keyword search only");
    return undefined;
  }
}

interface SearchOptions {
  semantic?: boolean;
  /** Also match SKU and barcode, and include archived products. */
  admin?: boolean;
  createdByVendorId?: string;
}

/**
 * Ranked product ids for `q`; empty when nothing matches. Every product search goes through here:
 * the index answers first, and Postgres takes over when it is off, failing or finds nothing (not
 * indexed yet). Callers only filter and page the ids.
 */
export async function searchProductIds(q: string, options: SearchOptions = {}): Promise<string[]> {
  const indexed = await searchIndexedIds(q, options);
  if (indexed?.length) return indexed;
  return searchProductIdsInPostgres(q, { admin: options.admin, createdByVendorId: options.createdByVendorId, limit: POSTGRES_ID_LIMIT });
}

/**
 * Null when the index is off or failing. `semantic` (results page, voice) retries a thin keyword
 * result with the query vector; typeahead never pays for it.
 */
async function searchIndexedIds(q: string, options: SearchOptions): Promise<string[] | null> {
  if (!searchIndexEnabled()) return null;
  const base = { q, admin: options.admin, createdByVendorId: options.createdByVendorId, limit: SEARCH_ID_LIMIT };
  const keyword = await trySearchIndex("search", (index) => index.search(base), null);
  if (!keyword || !options.semantic || keyword.length >= SEMANTIC_BELOW_HITS) return keyword;
  const vector = await queryVector(q);
  if (!vector) return keyword;
  return trySearchIndex("search", (index) => index.search({ ...base, vector }), keyword);
}

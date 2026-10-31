import { prisma } from "../../infra/db/prisma.js";
import { logger } from "../../infra/logging/logger.js";
import { embed } from "../../integrations/ai/ai.js";
import { aiEnabled } from "../../integrations/ai/ai-config.js";
import { inBackground } from "../../integrations/notify/index.js";
import { requireSearchIndex, searchIndexEnabled, trySearchIndex } from "../../integrations/search/search-index.js";
import type { ProductDoc } from "../../integrations/search/search-index.port.js";
import { AppError } from "../../shared/errors/app-error.js";

/** How many ranked ids a search asks for; Postgres then filters (location, stock) and pages them. */
export const SEARCH_ID_LIMIT = 250;
/** Shorter queries are still being typed: keyword + typo search only, no embedding call. */
const SEMANTIC_MIN_CHARS = 4;
const QUERY_EMBED_TIMEOUT_MS = 1_500;
/**
 * The vector is a safety net, not the main ranking: on this catalog BGE-M3 adds little once tags
 * exist and costs ~1 s per uncached query. So it runs only when keywords find fewer hits than this.
 */
const SEMANTIC_BELOW_HITS = 3;
const REINDEX_BATCH = 100;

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
    tagsHinglish: profile?.tagsHinglish ?? [],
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
    return;
  }
  const doc = toDoc(row);
  if (options.embed) {
    try {
      const [full] = await withEmbeddings([doc]);
      if (full) return trySearchIndex("upsert", (index) => index.upsert([full]), undefined);
    } catch (error) {
      // Keyword search still works without a fresh vector; the nightly reindex embeds it again.
      logger.warn({ productId, err: error instanceof Error ? error.message : error }, "Product embedding failed");
    }
  }
  await trySearchIndex("patch", (index) => index.patch([doc]), undefined);
}

/** After commit, off the response path. */
export function queueIndexProduct(productId: string, options: { embed?: boolean } = {}) {
  if (!searchIndexEnabled()) return;
  inBackground(() => indexProduct(productId, options));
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
  logger.info({ ...result, ms: Date.now() - startedAt }, "Search index rebuilt");
  return { ...result, ms: Date.now() - startedAt };
}

/** Daily cron part; "off" when no index is configured. */
export async function nightlyReindex() {
  return searchIndexEnabled() ? reindexAll() : "off";
}

async function queryVector(q: string): Promise<number[] | undefined> {
  if (q.length < SEMANTIC_MIN_CHARS || !aiEnabled("embed")) return undefined;
  try {
    return (await embed([q], { timeoutMs: QUERY_EMBED_TIMEOUT_MS })).data[0];
  } catch (error) {
    logger.warn({ err: error instanceof Error ? error.message : error }, "Query embedding failed, keyword search only");
    return undefined;
  }
}

/**
 * Ranked product ids for `q`, or null when the index is off or failing, in which case the caller
 * runs its Postgres search. `semantic` (results page, voice) retries a thin keyword result with the
 * query vector; typeahead never pays for it.
 */
export async function searchProductIds(q: string, options: { semantic?: boolean; admin?: boolean; createdByVendorId?: string; limit?: number } = {}): Promise<string[] | null> {
  if (!searchIndexEnabled()) return null;
  const base = { q, admin: options.admin, createdByVendorId: options.createdByVendorId, limit: options.limit ?? SEARCH_ID_LIMIT };
  const keyword = await trySearchIndex("search", (index) => index.search(base), null);
  if (!keyword || !options.semantic || keyword.length >= SEMANTIC_BELOW_HITS) return keyword;
  const vector = await queryVector(q);
  if (!vector) return keyword;
  return trySearchIndex("search", (index) => index.search({ ...base, vector }), keyword);
}

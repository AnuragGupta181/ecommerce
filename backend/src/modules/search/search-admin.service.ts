import { prisma } from "../../infra/db/prisma.js";
import { aiEnabled } from "../../integrations/ai/ai-config.js";
import { requireSearchIndex } from "../../integrations/search/search-index.js";
import { MAX_TAG_ATTEMPTS } from "./search-profile.service.js";
import { trendingSearches, zeroResultSearches } from "./search-terms.service.js";

async function indexHealth() {
  const index = requireSearchIndex();
  if (!index) return { driver: "off" as const, ok: false, latencyMs: null };
  const startedAt = Date.now();
  try {
    await index.ping();
    return { driver: index.driver, ok: true, latencyMs: Date.now() - startedAt };
  } catch {
    return { driver: index.driver, ok: false, latencyMs: Date.now() - startedAt };
  }
}

/** The admin search page: is everything up, how far tagging got, and what shoppers fail to find. */
export async function searchStatus() {
  const [index, groups, gaveUp, zeroResults, trending] = await Promise.all([
    indexHealth(),
    prisma.productSearchProfile.groupBy({ by: ["status"], _count: true }),
    prisma.productSearchProfile.count({ where: { status: "FAILED", attempts: { gte: MAX_TAG_ATTEMPTS } } }),
    zeroResultSearches(50),
    trendingSearches(20),
  ]);
  const counts = { PENDING: 0, READY: 0, FAILED: 0, ...Object.fromEntries(groups.map((group) => [group.status, group._count])) };
  return {
    index,
    ai: { tags: aiEnabled("tags"), embed: aiEnabled("embed") },
    profiles: { ...counts, gaveUp },
    zeroResults,
    trending,
  };
}

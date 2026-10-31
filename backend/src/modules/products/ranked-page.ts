import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infra/db/prisma.js";
import { toSkipTake } from "../../shared/utils/pagination.js";

/**
 * One page of search results in the index's order (Postgres cannot sort by it): keeps the ranked
 * ids that pass `where`, then slices the page. `sortByRank` puts loaded rows back in that order.
 */
export async function rankedPage(where: Prisma.ProductWhereInput, rank: string[], query: { page: number; limit: number }) {
  const matching = new Set((await prisma.product.findMany({ where, select: { id: true } })).map((row) => row.id));
  const ordered = rank.filter((id) => matching.has(id));
  const { skip, take } = toSkipTake(query);
  const pageIds = ordered.slice(skip, skip + take);
  const position = new Map(pageIds.map((id, i) => [id, i]));
  const sortByRank = <T extends { id: string }>(rows: T[]) => rows.sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0));
  return { pageIds, total: ordered.length, sortByRank };
}

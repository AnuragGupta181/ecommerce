import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { pageMeta, paginationQuery, toSkipTake } from "../../shared/utils/pagination.js";
import { prisma } from "../../infra/db/prisma.js";
import { optionalDayRange } from "../../shared/utils/day-range.js";

export const counterSaleListQuery = paginationQuery.extend({
  branchId: z.string().optional(),
  ...optionalDayRange,
});

export type CounterSaleListQuery = z.infer<typeof counterSaleListQuery>;

export async function listCounterSales(vendorId: string, query: CounterSaleListQuery) {
  const where: Prisma.CounterSaleWhereInput = {
    vendorId,
    branchId: query.branchId,
    createdAt: query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
  };
  const [items, total, sum] = await Promise.all([
    prisma.counterSale.findMany({ where, orderBy: { createdAt: "desc" }, ...toSkipTake(query), include: { _count: { select: { items: true } } } }),
    prisma.counterSale.count({ where }),
    prisma.counterSale.aggregate({ where, _sum: { total: true } }),
  ]);
  return { items: items.map(({ _count, ...sale }) => ({ ...sale, itemCount: _count.items })), meta: { ...pageMeta(query, total), totalAmount: sum._sum.total ?? 0 } };
}

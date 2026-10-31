import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { pageMeta, paginationQuery, toSkipTake } from "../../shared/utils/pagination.js";
import { prisma } from "../../infra/db/prisma.js";
import { optionalDayRange } from "../../shared/utils/day-range.js";

export const counterSaleListQuery = paginationQuery.extend({
  branchId: z.string().optional(),
  /** Bill number, or the customer's phone. */
  q: z.string().trim().max(40).optional(),
  ...optionalDayRange,
});

export type CounterSaleListQuery = z.infer<typeof counterSaleListQuery>;

/** Bills for a shop (or every shop for an admin), newest first; `q` finds a bill number or phone. */
export async function listCounterSales(vendorId: string | undefined, query: CounterSaleListQuery) {
  const digits = query.q?.replace(/\D/g, "") ?? "";
  const where: Prisma.CounterSaleWhereInput = {
    ...(vendorId ? { vendorId } : {}),
    branchId: query.branchId,
    createdAt: query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
    ...(query.q
      ? { OR: [{ number: { contains: query.q.toUpperCase() } }, ...(digits.length >= 4 ? [{ customerPhone: { contains: digits.slice(-10) } }] : [])] }
      : {}),
  };
  const [items, total, sum] = await Promise.all([
    prisma.counterSale.findMany({ where, orderBy: { createdAt: "desc" }, ...toSkipTake(query), include: { _count: { select: { items: true } } } }),
    prisma.counterSale.count({ where }),
    prisma.counterSale.aggregate({ where, _sum: { total: true } }),
  ]);
  return { items: items.map(({ _count, ...sale }) => ({ ...sale, itemCount: _count.items })), meta: { ...pageMeta(query, total), totalAmount: sum._sum.total ?? 0 } };
}

import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infra/db/prisma.js";

/** What was refunded out of these orders. Subtract it wherever their totals are added up. */
export async function returnedFrom(order: Prisma.OrderWhereInput) {
  const { _sum } = await prisma.orderReturn.aggregate({ where: { status: "REFUNDED", order }, _sum: { goodsAmount: true, commissionBack: true, refundAmount: true, membershipBack: true } });
  return { goods: _sum.goodsAmount ?? 0, commission: _sum.commissionBack ?? 0, paid: (_sum.refundAmount ?? 0) + (_sum.membershipBack ?? 0) };
}

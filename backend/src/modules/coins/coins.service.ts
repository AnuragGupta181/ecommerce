
import { AppError } from "../../shared/errors/app-error.js";
import { pageMeta, toSkipTake, type PaginationQuery } from "../../shared/utils/pagination.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import type { CoinChange } from "./coins.types.js";

/** Updates the balance atomically (never below zero) and writes a ledger row. */
export async function changeCoins(db: Db, change: CoinChange) {
  if (change.amount === 0) return;
  const guard = change.amount < 0 ? { coinBalance: { gte: -change.amount } } : {};
  const { count } = await db.user.updateMany({
    where: { id: change.userId, ...guard },
    data: { coinBalance: { increment: change.amount } },
  });
  if (count === 0) throw AppError.badRequest("Not enough coins");

  const { coinBalance } = await db.user.findUniqueOrThrow({ where: { id: change.userId }, select: { coinBalance: true } });
  await db.coinTransaction.create({
    data: {
      userId: change.userId,
      type: change.type,
      amount: change.amount,
      balanceAfter: coinBalance,
      orderId: change.orderId,
      counterSaleId: change.counterSaleId,
      note: change.note,
    },
  });
}

export async function getCoinSummary(userId: string, query: PaginationQuery) {
  const where = { userId };
  const [user, items, total, earned, pending] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { coinBalance: true } }),
    prisma.coinTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toSkipTake(query),
      include: { order: { select: { orderNumber: true } } },
    }),
    prisma.coinTransaction.count({ where }),
    prisma.coinTransaction.aggregate({ where: { userId, amount: { gt: 0 } }, _sum: { amount: true } }),
    // Coins promised on orders that haven't been delivered yet.
    prisma.order.aggregate({
      where: { userId, status: { in: ["PLACED", "CONFIRMED", "PACKED", "RIDER_ASSIGNED", "OUT_FOR_DELIVERY"] } },
      _sum: { coinsToEarn: true },
    }),
  ]);
  return {
    balance: user.coinBalance,
    lifetimeEarned: earned._sum.amount ?? 0,
    pending: pending._sum.coinsToEarn ?? 0,
    history: items.map(({ order, ...txn }) => ({ ...txn, orderNumber: order?.orderNumber ?? null })),
    meta: pageMeta(query, total),
  };
}

export async function adminAdjustCoins(userId: string, amount: number, note: string) {
  await prisma.$transaction((tx) => changeCoins(tx, { userId, amount, type: "ADJUST", note }));
  return prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, coinBalance: true } });
}

/** Coins a phone number earned at shop counters before it had an account, credited at sign-up. */
export async function claimPendingCoins(db: Db, userId: string, phone: string) {
  const pending = await db.pendingCoins.findMany({ where: { phone, claimedAt: null }, select: { id: true, amount: true } });
  const total = pending.reduce((sum, row) => sum + row.amount, 0);
  if (total === 0) return 0;
  const { count } = await db.pendingCoins.updateMany({ where: { id: { in: pending.map((row) => row.id) }, claimedAt: null }, data: { claimedAt: new Date(), claimedById: userId } });
  if (count !== pending.length) return 0;
  await changeCoins(db, { userId, amount: total, type: "EARN", note: "Coins earned at shop counters" });
  return total;
}


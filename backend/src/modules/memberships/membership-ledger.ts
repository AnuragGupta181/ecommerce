import type { MembershipEntryType, PaymentMode } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { Db } from "../../infra/db/prisma.js";

export type MembershipMove = {
  type: MembershipEntryType;
  /** Signed paise. */
  deposit: number;
  bonus: number;
  mode?: PaymentMode;
  reference?: string;
  branchId?: string;
  series?: string | null;
  counterSaleId?: string;
  orderId?: string;
  actorId?: string;
  note?: string;
};

/**
 * The only way a membership balance changes: a guarded update (never below zero, even with two
 * counters spending at once) and the entry recording it, in the caller's transaction.
 */
export async function moveMembership(db: Db, membershipId: string, move: MembershipMove) {
  const { count } = await db.membership.updateMany({
    where: { id: membershipId, depositBalance: { gte: Math.max(0, -move.deposit) }, bonusBalance: { gte: Math.max(0, -move.bonus) } },
    data: { depositBalance: { increment: move.deposit }, bonusBalance: { increment: move.bonus } },
  });
  if (count === 0) throw AppError.conflict("The membership balance changed. Look it up again.");
  const after = await db.membership.findUniqueOrThrow({ where: { id: membershipId }, select: { depositBalance: true, bonusBalance: true } });
  return db.membershipEntry.create({
    data: {
      membershipId,
      type: move.type,
      depositDelta: move.deposit,
      bonusDelta: move.bonus,
      depositAfter: after.depositBalance,
      bonusAfter: after.bonusBalance,
      mode: move.mode,
      reference: move.reference,
      branchId: move.branchId,
      series: move.series ?? null,
      counterSaleId: move.counterSaleId,
      orderId: move.orderId,
      actorId: move.actorId,
      note: move.note,
    },
  });
}

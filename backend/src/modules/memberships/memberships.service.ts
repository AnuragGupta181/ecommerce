import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { formatINR } from "../../shared/utils/money.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { toE164 } from "../../shared/utils/phone.js";
import { logger } from "../../infra/logging/logger.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { createInAppNotification, inBackground, sendCustomerNotice, sendWhatsAppText } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { isOwner, ownerApproval } from "../vendors/owner-pin.service.js";
import { membershipAvailable, membershipSplit } from "../pricing/pricing.js";
import { moveMembership } from "./membership-ledger.js";
import type { AdminMembershipQuery, MembershipListQuery, PlanInput, PlanPatch, RefundInput, SellInput } from "./memberships.schema.js";

/**
 * Shop memberships (ADR 0006): a deposit that is the customer's money (never expires, refunded
 * with the owner's approval) and a bonus that is the shop's (expires, pays at most a share of a
 * bill). Usable only at the shop that sold it.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN = { in: ["ACTIVE", "EXPIRED"] as ("ACTIVE" | "EXPIRED")[] };

// ───────────────────────── plans ─────────────────────────

async function assertOwner(actor: AuditActor) {
  if (!(await isOwner(actor))) throw AppError.forbidden("Only the owner can change membership plans");
}

export function listPlans(vendorId: string) {
  return prisma.membershipPlan.findMany({ where: { vendorId }, orderBy: [{ isActive: "desc" }, { deposit: "asc" }] });
}

export async function createPlan(vendorId: string, input: PlanInput, actor: AuditActor) {
  await assertOwner(actor);
  return prisma.$transaction(async (tx) => {
    const plan = await tx.membershipPlan.create({ data: { ...input, vendorId } });
    await audit(tx, actor, { action: "membership_plan.create", entity: "MembershipPlan", entityId: plan.id, vendorId, data: input });
    return plan;
  });
}

export async function updatePlan(vendorId: string, id: string, input: PlanPatch, actor: AuditActor) {
  await assertOwner(actor);
  const plan = await prisma.membershipPlan.findFirst({ where: { id, vendorId } });
  if (!plan) throw AppError.notFound("Plan");
  // Members keep what they bought; a change only applies to the next sale.
  return prisma.$transaction(async (tx) => {
    const updated = await tx.membershipPlan.update({ where: { id }, data: input });
    await audit(tx, actor, { action: "membership_plan.update", entity: "MembershipPlan", entityId: id, vendorId, data: input });
    return updated;
  });
}

// ───────────────────────── members ─────────────────────────

/** The customer's membership at this shop that still holds money (active or past its end), if any. */
export function openMembership(db: Db, vendorId: string, phone: string) {
  return db.membership.findFirst({ where: { vendorId, phone, status: OPEN }, include: { plan: { select: { name: true } } } });
}

function notifyMember(phone: string, userId: string | null, title: string, text: string) {
  inBackground(async () => {
    await sendWhatsAppText({ recipientType: "CUSTOMER", to: phone, template: "membership_update", text });
    if (!userId) return;
    await createInAppNotification(userId, "SYSTEM", title, text);
    await sendCustomerNotice(userId, (name) => emails.memberships.membershipUpdate(name, title, text.replace(/^GroLo: /, "")));
  });
}

/** Sells a plan, or renews the customer's open membership: money and bonus added, end pushed out. */
export async function sellMembership(vendorId: string, input: SellInput, actor: AuditActor) {
  const phone = toE164(input.phone);
  const result = await prisma.$transaction(async (tx) => {
    const plan = await tx.membershipPlan.findFirst({ where: { id: input.planId, vendorId, isActive: true } });
    if (!plan) throw AppError.notFound("Plan");
    const branch = await tx.branch.findFirst({ where: { id: input.branchId, vendorId }, select: { id: true } });
    if (!branch) throw AppError.notFound("Branch");
    const user = await tx.user.findUnique({ where: { phone }, select: { id: true, role: true } });
    const userId = user?.role === "CUSTOMER" ? user.id : null;
    const now = new Date();
    const existing = await openMembership(tx, vendorId, phone);
    const membership = existing
      ? await tx.membership.update({
          where: { id: existing.id },
          data: { planId: plan.id, status: "ACTIVE", endsAt: new Date(Math.max(existing.endsAt.getTime(), now.getTime()) + plan.durationDays * DAY_MS), userId: existing.userId ?? userId, name: input.name ?? existing.name },
        })
      : await tx.membership.create({
          data: { vendorId, planId: plan.id, phone, userId, name: input.name, endsAt: new Date(now.getTime() + plan.durationDays * DAY_MS), depositBalance: 0, bonusBalance: 0, createdById: actor.id },
        });
    await moveMembership(tx, membership.id, {
      type: "JOIN",
      deposit: plan.deposit,
      bonus: plan.bonus,
      mode: input.mode,
      reference: input.reference,
      branchId: input.branchId,
      series: input.series,
      actorId: actor.id,
      note: `${existing ? "Renewed" : "Joined"} ${plan.name}`,
    });
    await audit(tx, actor, { action: existing ? "membership.renew" : "membership.join", entity: "Membership", entityId: membership.id, vendorId, data: { planId: plan.id, deposit: plan.deposit, bonus: plan.bonus, mode: input.mode, phone } });
    return { id: membership.id, userId: membership.userId, plan, renewed: !!existing };
  });
  const shop = await prisma.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { shopName: true } });
  notifyMember(
    phone,
    result.userId,
    "Membership active",
    `${shop.shopName}: ${result.renewed ? "membership renewed" : "welcome to"} ${result.plan.name}. ${formatINR(result.plan.deposit)} deposit${result.plan.bonus ? ` + ${formatINR(result.plan.bonus)} bonus` : ""} to spend at the shop.`,
  );
  return getMembership(vendorId, result.id);
}

export async function getMembership(vendorId: string, id: string) {
  const membership = await prisma.membership.findFirst({
    where: { id, vendorId },
    include: { plan: true, entries: { orderBy: { createdAt: "desc" }, take: 100 } },
  });
  if (!membership) throw AppError.notFound("Membership");
  return membership;
}

/** For the counter: the membership on this phone and what it can pay on a bill of `total`. */
export async function membershipForPhone(vendorId: string, rawPhone: string, total: number) {
  const membership = await openMembership(prisma, vendorId, toE164(rawPhone));
  if (!membership) return null;
  return summaryOf(membership, total);
}

export function summaryOf(membership: { id: string; status: string; endsAt: Date; depositBalance: number; bonusBalance: number; name: string | null; plan: { name: string } }, total: number) {
  return {
    id: membership.id,
    planName: membership.plan.name,
    name: membership.name,
    status: membership.status,
    endsAt: membership.endsAt,
    depositBalance: membership.depositBalance,
    bonusBalance: membership.bonusBalance,
    /** Most this bill can take from the membership. */
    available: membershipAvailable(total, { deposit: membership.depositBalance, bonus: membership.bonusBalance }).max,
  };
}

/**
 * Pays part of a counter bill from the customer's membership, inside the bill's transaction.
 * Returns how much came from the bonus (shop money, so it earns no coins).
 */
export async function spendMembershipAtCounter(
  tx: Db,
  sale: { vendorId: string; phone: string | null; amount: number; total: number; saleId: string; number: string; branchId: string; series?: string | null; actorId: string },
) {
  if (!sale.phone) throw AppError.badRequest("Paying from a membership needs the customer's phone number");
  const membership = await openMembership(tx, sale.vendorId, sale.phone);
  if (!membership) throw AppError.badRequest("No membership on this phone number at your shop");
  const split = membershipSplit(sale.amount, sale.total, { deposit: membership.depositBalance, bonus: membership.bonusBalance });
  if ("error" in split) throw AppError.badRequest(split.error);
  await moveMembership(tx, membership.id, {
    type: "SPEND",
    deposit: -split.deposit,
    bonus: -split.bonus,
    branchId: sale.branchId,
    series: sale.series,
    counterSaleId: sale.saleId,
    actorId: sale.actorId,
    note: `Bill ${sale.number}`,
  });
  return { ...split, membershipId: membership.id, userId: membership.userId };
}

export async function listMemberships(vendorId: string, query: MembershipListQuery) {
  return membershipPage({ vendorId }, query);
}

async function membershipPage(scope: { vendorId?: string }, query: MembershipListQuery) {
  const and: Prisma.MembershipWhereInput[] = [scope];
  if (query.status) and.push({ status: query.status });
  if (query.q) and.push({ OR: [{ phone: { contains: query.q } }, { name: { contains: query.q, mode: "insensitive" } }] });
  const where: Prisma.MembershipWhereInput = { AND: and };
  const [rows, total, held] = await Promise.all([
    prisma.membership.findMany({ where, orderBy: { createdAt: "desc" }, ...toSkipTake(query), include: { plan: { select: { name: true } }, vendor: { select: { id: true, shopName: true } } } }),
    prisma.membership.count({ where }),
    // What the shop owes its members: deposits are refundable, bonuses are a promise.
    prisma.membership.aggregate({ where: { ...scope, status: OPEN }, _sum: { depositBalance: true, bonusBalance: true }, _count: true }),
  ]);
  return {
    items: rows,
    meta: { ...pageMeta(query, total), held: { members: held._count, deposits: held._sum.depositBalance ?? 0, bonuses: held._sum.bonusBalance ?? 0 } },
  };
}

export function listMembershipsAdmin(query: AdminMembershipQuery) {
  return membershipPage(query.vendorId ? { vendorId: query.vendorId } : {}, query);
}

/** Pays back the whole deposit and closes the membership; the bonus is forfeited. Owner's approval. */
export async function refundMembership(vendorId: string, id: string, input: RefundInput, actor: AuditActor) {
  const approval = await ownerApproval(vendorId, actor, input.ownerPin, "A membership refund");
  const membership = await prisma.membership.findFirst({ where: { id, vendorId, status: OPEN } });
  if (!membership) throw AppError.notFound("Open membership");
  const branch = await prisma.branch.findFirst({ where: { id: input.branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
  const refunded = await prisma.$transaction(async (tx) => {
    const current = await tx.membership.findUniqueOrThrow({ where: { id } });
    await moveMembership(tx, id, {
      type: "REFUND",
      deposit: -current.depositBalance,
      bonus: -current.bonusBalance,
      mode: input.mode,
      reference: input.reference,
      branchId: input.branchId,
      series: input.series,
      actorId: actor.id,
      note: current.bonusBalance ? `Deposit refunded; ${formatINR(current.bonusBalance)} bonus forfeited` : "Deposit refunded",
    });
    await tx.membership.update({ where: { id }, data: { status: "CLOSED" } });
    await audit(tx, actor, { action: "membership.refund", entity: "Membership", entityId: id, vendorId, data: { deposit: current.depositBalance, bonusForfeited: current.bonusBalance, mode: input.mode, approvedBy: approval.approvedBy } });
    return current.depositBalance;
  });
  notifyMember(membership.phone, membership.userId, "Membership refunded", `${formatINR(refunded)} of your membership deposit was paid back by ${input.mode === "UPI" ? "UPI" : "cash"}. The membership is closed.`);
  return getMembership(vendorId, id);
}

/** Daily: memberships past their end lose what is left of the bonus; the deposit stays theirs. */
export async function expireMemberships(now = new Date()) {
  const due = await prisma.membership.findMany({ where: { status: "ACTIVE", endsAt: { lte: now } }, select: { id: true, bonusBalance: true } });
  let expired = 0;
  for (const row of due) {
    try {
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.membership.updateMany({ where: { id: row.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
        if (count === 0) return;
        const current = await tx.membership.findUniqueOrThrow({ where: { id: row.id }, select: { bonusBalance: true } });
        if (current.bonusBalance > 0) await moveMembership(tx, row.id, { type: "EXPIRE", deposit: 0, bonus: -current.bonusBalance, note: "Bonus expired with the membership" });
        expired += 1;
      });
    } catch (error) {
      logger.warn({ err: error, membershipId: row.id }, "Membership expiry failed; the next run retries it");
    }
  }
  return expired;
}

/** Whether these customers hold an open membership at the shop, for the Member tag. */
export async function memberPhones(vendorId: string, phones: string[]) {
  const rows = await prisma.membership.findMany({ where: { vendorId, phone: { in: phones }, status: OPEN }, select: { phone: true } });
  return new Set(rows.map((row) => row.phone));
}

// ───────────────────────── online orders ─────────────────────────

/**
 * What the customer's membership at this shop can pay on an online order of `payable`, found by
 * the phone on their account. `used` is all of it when they chose to use it, else nothing.
 */
export async function membershipForOrder(db: Db, userId: string, vendorId: string, payable: number, use: boolean) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { phone: true } });
  if (!user?.phone) return null;
  const membership = await openMembership(db, vendorId, user.phone);
  if (!membership) return null;
  const available = membershipAvailable(payable, { deposit: membership.depositBalance, bonus: membership.bonusBalance }).max;
  const used = use ? available : 0;
  return { id: membership.id, planName: membership.plan.name, depositBalance: membership.depositBalance, bonusBalance: membership.bonusBalance, available, used, toPay: payable - used };
}

export async function spendMembershipOnOrder(tx: Db, membershipId: string, order: { id: string; orderNumber: string; amount: number; payable: number; actorId: string }) {
  const membership = await tx.membership.findUniqueOrThrow({ where: { id: membershipId } });
  const split = membershipSplit(order.amount, order.payable, { deposit: membership.depositBalance, bonus: membership.bonusBalance });
  if ("error" in split) throw AppError.conflict("Your membership balance changed. Check the total and place the order again.");
  await moveMembership(tx, membershipId, { type: "SPEND", deposit: -split.deposit, bonus: -split.bonus, orderId: order.id, actorId: order.actorId, note: `Order ${order.orderNumber}` });
}

/**
 * A cancelled or returned order gives back what it took. The deposit always comes back; the bonus
 * only while the membership is still active (an ended one has no bonus to hold). A refunded,
 * closed membership reopens as ended, so the money can be spent or refunded again.
 */
export async function returnMembershipForOrder(tx: Db, order: { id: string; orderNumber: string; membershipId: string | null; membershipUsed: number }, actorId: string) {
  if (!order.membershipId || order.membershipUsed <= 0) return;
  const [spent, returned, membership] = await Promise.all([
    tx.membershipEntry.aggregate({ where: { orderId: order.id, type: "SPEND" }, _sum: { depositDelta: true, bonusDelta: true } }),
    tx.membershipEntry.count({ where: { orderId: order.id, type: "RETURN" } }),
    tx.membership.findUniqueOrThrow({ where: { id: order.membershipId }, select: { status: true } }),
  ]);
  if (returned > 0) return;
  if (membership.status === "CLOSED") await tx.membership.update({ where: { id: order.membershipId }, data: { status: "EXPIRED" } });
  await moveMembership(tx, order.membershipId, {
    type: "RETURN",
    deposit: -(spent._sum.depositDelta ?? 0),
    bonus: membership.status === "ACTIVE" ? -(spent._sum.bonusDelta ?? 0) : 0,
    orderId: order.id,
    actorId,
    note: `Back from order ${order.orderNumber}`,
  });
}

/**
 * A part return gives back the matching part of what the membership paid: `before` and `after` are the
 * running totals given back. Same rules as above for the bonus and for a closed membership.
 */
export async function returnMembershipShare(tx: Db, order: { id: string; orderNumber: string; membershipId: string | null; membershipUsed: number }, before: number, after: number, actorId: string) {
  if (!order.membershipId || after <= before) return;
  const [spent, membership] = await Promise.all([
    tx.membershipEntry.aggregate({ where: { orderId: order.id, type: "SPEND" }, _sum: { bonusDelta: true } }),
    tx.membership.findUniqueOrThrow({ where: { id: order.membershipId }, select: { status: true } }),
  ]);
  const bonusSpent = -(spent._sum.bonusDelta ?? 0);
  const bonusUpTo = (total: number) => Math.floor((bonusSpent * total) / order.membershipUsed);
  const bonus = bonusUpTo(after) - bonusUpTo(before);
  if (membership.status === "CLOSED") await tx.membership.update({ where: { id: order.membershipId }, data: { status: "EXPIRED" } });
  await moveMembership(tx, order.membershipId, {
    type: "RETURN",
    deposit: after - before - bonus,
    bonus: membership.status === "ACTIVE" ? bonus : 0,
    orderId: order.id,
    actorId,
    note: `Returned goods from order ${order.orderNumber}`,
  });
}

/** The customer's own memberships, by the phone on their account. */
export async function customerMemberships(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
  if (!user?.phone) return [];
  return prisma.membership.findMany({
    where: { phone: user.phone, status: OPEN },
    orderBy: { endsAt: "desc" },
    select: {
      id: true,
      status: true,
      endsAt: true,
      depositBalance: true,
      bonusBalance: true,
      plan: { select: { name: true } },
      vendor: { select: { id: true, slug: true, shopName: true } },
      entries: { orderBy: { createdAt: "desc" }, take: 20, select: { id: true, type: true, depositDelta: true, bonusDelta: true, note: true, createdAt: true } },
    },
  });
}

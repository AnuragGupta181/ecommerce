import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infra/db/prisma.js";
import { createInAppNotification, inBackground, sendNotice } from "../../integrations/notify/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import { formatINR } from "../../shared/utils/money.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import type { ConfirmPurchaseInput, PurchaseListQuery } from "./memberships.schema.js";
import { sellMembership } from "./memberships.service.js";

/**
 * A membership bought from the app (ADR 0006): the customer pays the shop's UPI, says so, and the
 * shop confirms once the money shows. Confirming sells the plan through `sellMembership`, so the
 * ledger, the renewal rule and the notification are the same as at the counter.
 */

const OPEN = ["PENDING", "CLAIMED"] as const;

const purchaseSelect = {
  id: true,
  status: true,
  deposit: true,
  bonus: true,
  reference: true,
  claimedAt: true,
  rejectReason: true,
  createdAt: true,
  plan: { select: { id: true, name: true, durationDays: true } },
  vendor: { select: { id: true, slug: true, shopName: true, counterUpi: true, payoutUpi: true } },
} satisfies Prisma.MembershipPurchaseSelect;

type PurchaseRow = Prisma.MembershipPurchaseGetPayload<{ select: typeof purchaseSelect }>;

/** What the app shows: the plan, what to pay and where. Never the shop's other customers. */
function toView({ vendor, ...row }: PurchaseRow) {
  return { ...row, vendor: { id: vendor.id, slug: vendor.slug, shopName: vendor.shopName, upi: vendor.counterUpi ?? vendor.payoutUpi ?? null } };
}

// ───────────────────────── customer ─────────────────────────

/** Starts (or reopens) the purchase of a plan. One open purchase per customer and shop. */
export async function startPurchase(userId: string, planId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true } });
  if (!user.phone) throw AppError.badRequest("Add your phone number to your account first. The shop finds your membership by it.");
  const plan = await prisma.membershipPlan.findFirst({
    where: { id: planId, isActive: true, vendor: { status: "APPROVED" } },
    select: { id: true, vendorId: true, deposit: true, bonus: true, vendor: { select: { counterUpi: true, payoutUpi: true } } },
  });
  if (!plan) throw AppError.notFound("Membership plan");
  if (!(plan.vendor.counterUpi ?? plan.vendor.payoutUpi)) throw AppError.badRequest("This shop has not added its UPI yet. Please join at the shop counter.");

  const open = await prisma.membershipPurchase.findFirst({ where: { userId, vendorId: plan.vendorId, status: { in: [...OPEN] } } });
  // A customer who already said they paid keeps that purchase; switching plans mid-way would orphan the payment.
  if (open?.status === "CLAIMED") throw AppError.conflict("Your payment for this shop is waiting for the shop to confirm.");
  const data = { planId: plan.id, deposit: plan.deposit, bonus: plan.bonus };
  const saved = open
    ? await prisma.membershipPurchase.update({ where: { id: open.id }, data, select: purchaseSelect })
    : await prisma.membershipPurchase.create({ data: { ...data, vendorId: plan.vendorId, userId, phone: user.phone }, select: purchaseSelect });
  return toView(saved);
}

async function ownPurchase(userId: string, id: string) {
  const row = await prisma.membershipPurchase.findFirst({ where: { id, userId }, select: { id: true, status: true, vendorId: true, deposit: true, bonus: true, plan: { select: { name: true } } } });
  if (!row) throw AppError.notFound("Membership purchase");
  return row;
}

/** The customer says they paid; the shop is told to look for the money. */
export async function claimPurchase(userId: string, id: string, reference?: string) {
  const row = await ownPurchase(userId, id);
  if (!(OPEN as readonly string[]).includes(row.status)) throw AppError.conflict("This purchase is already closed.");
  const updated = await prisma.membershipPurchase.update({ where: { id }, data: { status: "CLAIMED", claimedAt: new Date(), reference: reference ?? undefined }, select: purchaseSelect });
  inBackground(async () => {
    const vendor = await prisma.vendor.findUnique({ where: { id: row.vendorId }, select: { email: true } });
    await sendNotice({
      recipientType: "VENDOR",
      to: vendor?.email,
      template: "membership_upi_claimed",
      subject: "Membership payment to check",
      heading: `Check ${formatINR(row.deposit)} arrived in your UPI`,
      lines: [`A customer says they paid for the ${row.plan.name} membership${reference ? ` (ref ${reference})` : ""}.`, "Confirm it under Memberships once the money shows in your account."],
    });
  });
  return toView(updated);
}

export async function cancelPurchase(userId: string, id: string) {
  const row = await ownPurchase(userId, id);
  if (!(OPEN as readonly string[]).includes(row.status)) throw AppError.conflict("This purchase is already closed.");
  return toView(await prisma.membershipPurchase.update({ where: { id }, data: { status: "CANCELLED", decidedAt: new Date() }, select: purchaseSelect }));
}

/** Open purchases first, then the last few decided ones, so the app can show what happened. */
export async function myPurchases(userId: string) {
  const rows = await prisma.membershipPurchase.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20, select: purchaseSelect });
  return rows.map(toView);
}

// ───────────────────────── shop ─────────────────────────

export async function listPurchases(vendorId: string, query: PurchaseListQuery) {
  const where: Prisma.MembershipPurchaseWhereInput = { vendorId, status: query.status === "OPEN" ? { in: [...OPEN] } : query.status };
  const [rows, total] = await Promise.all([
    prisma.membershipPurchase.findMany({
      where,
      orderBy: [{ claimedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      ...toSkipTake(query),
      select: { ...purchaseSelect, phone: true, user: { select: { name: true } } },
    }),
    prisma.membershipPurchase.count({ where }),
  ]);
  return { items: rows.map(({ user, ...row }) => ({ ...toView(row), phone: row.phone, customerName: user.name })), meta: pageMeta(query, total) };
}

async function openPurchase(vendorId: string, id: string) {
  const row = await prisma.membershipPurchase.findFirst({ where: { id, vendorId } });
  if (!row) throw AppError.notFound("Membership purchase");
  if (!(OPEN as readonly string[]).includes(row.status)) throw AppError.conflict("This purchase is already decided.");
  return row;
}

/** The shop saw the money: the plan is sold to the customer's phone and the purchase closes. */
export async function confirmPurchase(vendorId: string, id: string, input: ConfirmPurchaseInput, actor: AuditActor) {
  const row = await openPurchase(vendorId, id);
  const plan = await prisma.membershipPlan.findFirst({ where: { id: row.planId, vendorId, isActive: true } });
  if (!plan) throw AppError.conflict("This plan is no longer on sale. Reject the request and refund the customer.");
  if (plan.deposit !== row.deposit || plan.bonus !== row.bonus) throw AppError.conflict("The plan changed after the customer paid. Reject the request and refund the customer.");
  const branch = input.branchId ? { id: input.branchId } : await prisma.branch.findFirst({ where: { vendorId, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!branch) throw AppError.badRequest("The shop has no active branch to book this payment to.");

  // Claim the row first so a double tap cannot sell the plan twice.
  const claimed = await prisma.membershipPurchase.updateMany({ where: { id, vendorId, status: { in: [...OPEN] } }, data: { status: "CONFIRMED", decidedAt: new Date(), decidedById: actor.id } });
  if (claimed.count !== 1) throw AppError.conflict("This purchase is already decided.");
  try {
    const membership = await sellMembership(vendorId, { planId: row.planId, phone: row.phone, mode: "UPI", reference: input.reference ?? row.reference ?? undefined, branchId: branch.id }, actor);
    await prisma.membershipPurchase.update({ where: { id }, data: { membershipId: membership.id } });
    await audit(prisma, actor, { action: "membership.purchase.confirm", entity: "MembershipPurchase", entityId: id, vendorId, data: { membershipId: membership.id } });
    return membership;
  } catch (error) {
    await prisma.membershipPurchase.update({ where: { id }, data: { status: row.status, decidedAt: null, decidedById: null } });
    throw error;
  }
}

export async function rejectPurchase(vendorId: string, id: string, reason: string, actor: AuditActor) {
  const row = await openPurchase(vendorId, id);
  const updated = await prisma.membershipPurchase.update({ where: { id }, data: { status: "REJECTED", rejectReason: reason, decidedAt: new Date(), decidedById: actor.id }, select: purchaseSelect });
  await audit(prisma, actor, { action: "membership.purchase.reject", entity: "MembershipPurchase", entityId: id, vendorId, data: { reason } });
  inBackground(async () => {
    await createInAppNotification(row.userId, "SYSTEM", "Membership not confirmed", `${updated.vendor.shopName} could not confirm your membership payment: ${reason}. Contact the shop if you paid.`);
  });
  return toView(updated);
}

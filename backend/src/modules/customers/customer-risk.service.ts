import type { CancelCause, PaymentMethod, Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { createInAppNotification, inBackground, sendCustomerNotice } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { codRisk, PAY_LATER_METHODS, payLaterBlock, RISK_RULES, type PayLaterBlock } from "./customer-risk.js";
import type { CustomerReportQuery, ResolveReportInput } from "./customers.schema.js";

/** Pay-later risk: cancels count, COD turns off, shops report and admins flag defaulters. ADR 0006. */

const COUNTED: CancelCause[] = ["CUSTOMER", "REFUSED", "NOT_COLLECTED"];
const DAY_MS = 24 * 60 * 60 * 1000;

async function riskOf(db: Db, userId: string, now: Date) {
  const rows = await db.order.findMany({
    where: { userId, status: "CANCELLED", cancelCause: { in: COUNTED }, cancelledAt: { gt: new Date(now.getTime() - RISK_RULES.windowDays * DAY_MS) } },
    select: { cancelCause: true, createdAt: true, cancelledAt: true },
  });
  return codRisk(rows.map((row) => ({ cause: row.cancelCause, placedAt: row.createdAt, cancelledAt: row.cancelledAt ?? now })), now);
}

/**
 * Re-counts after a cancel and pushes the block date out when the customer crossed the line.
 * Runs in the cancel's transaction; never shortens a block an admin or an earlier cancel set.
 */
export async function refreshCodBlock(db: Db, userId: string, now = new Date()) {
  const risk = await riskOf(db, userId, now);
  if (!risk.blockUntil) return false;
  const { count } = await db.user.updateMany({
    where: { id: userId, OR: [{ codBlockedUntil: null }, { codBlockedUntil: { lt: risk.blockUntil } }] },
    data: { codBlockedUntil: risk.blockUntil },
  });
  return count > 0;
}

export function notifyCodBlocked(userId: string) {
  inBackground(async () => {
    await createInAppNotification(
      userId,
      "SYSTEM",
      "Cash on delivery is paused",
      `After several cancelled orders, please pay the shop by UPI before delivery for the next ${RISK_RULES.cleanDays} days.`,
    );
    await sendCustomerNotice(userId, (name) => emails.account.payLaterPaused(name, RISK_RULES.cleanDays));
  });
}

export async function payLaterFor(db: Db, userId: string, vendorId: string | null, now = new Date()): Promise<PayLaterBlock | null> {
  const [user, shopBlocked] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { isDefaulter: true, codBlockedUntil: true } }),
    vendorId ? db.vendorCodBlock.count({ where: { vendorId, userId } }) : Promise.resolve(0),
  ]);
  return payLaterBlock({ ...user, shopBlocked: shopBlocked > 0 }, now);
}

const BLOCK_MESSAGE: Record<PayLaterBlock["reason"], string> = {
  DEFAULTER: "Pay-later is off on your account. Please pay the shop by UPI first.",
  SHOP: "This shop takes prepaid orders only from you. Please pay the shop by UPI first.",
  CANCELS: "After several cancelled orders, pay-later is paused. Please pay the shop by UPI first.",
};

/** Throws PREPAID_ONLY when a pay-later method is chosen by someone who may not use it here. */
export async function assertPaymentAllowed(db: Db, userId: string, vendorId: string | null, method: PaymentMethod) {
  if (!PAY_LATER_METHODS.includes(method)) return;
  const block = await payLaterFor(db, userId, vendorId);
  if (block) throw new AppError("PREPAID_ONLY", BLOCK_MESSAGE[block.reason], { reason: block.reason, until: block.until });
}

export type RiskSummary = Awaited<ReturnType<typeof riskSummary>>;

/** What a shop or an admin sees next to a customer. */
export async function riskSummary(db: Db, userId: string, vendorId: string | null, now = new Date()) {
  const [risk, user, shopBlock] = await Promise.all([
    riskOf(db, userId, now),
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { isDefaulter: true, defaulterReason: true, codBlockedUntil: true } }),
    vendorId ? db.vendorCodBlock.findUnique({ where: { vendorId_userId: { vendorId, userId } }, select: { reason: true, createdAt: true } }) : Promise.resolve(null),
  ]);
  const payLater = payLaterBlock({ isDefaulter: user.isDefaulter, codBlockedUntil: user.codBlockedUntil, shopBlocked: !!shopBlock }, now);
  const level = user.isDefaulter ? "DEFAULTER" : payLater?.reason === "CANCELS" ? "COD_OFF" : risk.level === "COD_OFF" ? "WATCH" : risk.level;
  return {
    level,
    strikes: risk.strikes,
    refusals: risk.refusals,
    windowDays: RISK_RULES.windowDays,
    payLater,
    shopBlock,
    isDefaulter: user.isDefaulter,
    defaulterReason: user.defaulterReason,
  };
}

// ───────────────────────── vendor ─────────────────────────

async function assertShopCustomer(vendorId: string, userId: string) {
  const known = await prisma.order.count({ where: { vendorId, userId } });
  if (!known) throw AppError.notFound("Customer");
}

export async function setShopCodBlock(vendorId: string, userId: string, input: { blocked: boolean; reason?: string }, actor: AuditActor) {
  await assertShopCustomer(vendorId, userId);
  await prisma.$transaction(async (tx) => {
    if (input.blocked) {
      if (!input.reason) throw AppError.badRequest("Say why pay-later is turned off");
      await tx.vendorCodBlock.upsert({
        where: { vendorId_userId: { vendorId, userId } },
        create: { vendorId, userId, reason: input.reason, createdById: actor.id },
        update: { reason: input.reason },
      });
    } else {
      await tx.vendorCodBlock.deleteMany({ where: { vendorId, userId } });
    }
    await audit(tx, actor, { action: input.blocked ? "customer.cod_block" : "customer.cod_unblock", entity: "User", entityId: userId, vendorId, data: { reason: input.reason ?? null } });
  });
  return riskSummary(prisma, userId, vendorId);
}

export async function reportCustomer(vendorId: string, userId: string, input: { reason: string; orderId?: string }, actor: AuditActor) {
  await assertShopCustomer(vendorId, userId);
  if (input.orderId && !(await prisma.order.count({ where: { id: input.orderId, vendorId, userId } }))) throw AppError.notFound("Order");
  const open = await prisma.customerReport.findFirst({ where: { vendorId, userId, status: "OPEN" }, select: { id: true } });
  if (open) throw AppError.conflict("You already reported this customer; the admin is looking at it");
  return prisma.$transaction(async (tx) => {
    const report = await tx.customerReport.create({ data: { vendorId, userId, orderId: input.orderId, reason: input.reason, reportedById: actor.id } });
    await audit(tx, actor, { action: "customer.report", entity: "CustomerReport", entityId: report.id, vendorId, data: { userId, reason: input.reason } });
    return report;
  });
}

// ───────────────────────── admin ─────────────────────────

async function assertCustomer(userId: string) {
  const found = await prisma.user.count({ where: { id: userId, role: "CUSTOMER" } });
  if (!found) throw AppError.notFound("Customer");
}

async function writeDefaulter(tx: Db, userId: string, input: { isDefaulter: boolean; reason?: string }, actor: AuditActor) {
  if (input.isDefaulter && !input.reason) throw AppError.badRequest("Say why the customer is a defaulter");
  await tx.user.update({
    where: { id: userId },
    data: input.isDefaulter ? { isDefaulter: true, defaulterReason: input.reason, defaulterAt: new Date() } : { isDefaulter: false, defaulterReason: null, defaulterAt: null },
  });
  await audit(tx, actor, { action: input.isDefaulter ? "customer.defaulter" : "customer.defaulter_cleared", entity: "User", entityId: userId, data: { reason: input.reason ?? null } });
}

export async function setDefaulter(userId: string, input: { isDefaulter: boolean; reason?: string }, actor: AuditActor) {
  await assertCustomer(userId);
  await prisma.$transaction((tx) => writeDefaulter(tx, userId, input, actor));
  return riskSummary(prisma, userId, null);
}

/** Lifts the automatic block early, for a customer who explained their cancels. */
export async function clearCodBlock(userId: string, actor: AuditActor) {
  await assertCustomer(userId);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { codBlockedUntil: null } });
    await audit(tx, actor, { action: "customer.cod_block_cleared", entity: "User", entityId: userId });
  });
  return riskSummary(prisma, userId, null);
}

export async function listCustomerReports(query: CustomerReportQuery) {
  const where: Prisma.CustomerReportWhereInput = { status: query.status, userId: query.userId };
  const [rows, total] = await Promise.all([
    prisma.customerReport.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toSkipTake(query),
      include: {
        user: { select: { id: true, name: true, phone: true, isDefaulter: true, codBlockedUntil: true } },
        vendor: { select: { id: true, shopName: true } },
      },
    }),
    prisma.customerReport.count({ where }),
  ]);
  return { items: rows, meta: pageMeta(query, total) };
}

export async function resolveCustomerReport(id: string, input: ResolveReportInput, actor: AuditActor) {
  const report = await prisma.customerReport.findUnique({ where: { id } });
  if (!report) throw AppError.notFound("Report");
  if (report.status === "RESOLVED") throw AppError.conflict("This report is already resolved");
  return prisma.$transaction(async (tx) => {
    if (input.markDefaulter) await writeDefaulter(tx, report.userId, { isDefaulter: true, reason: input.resolution }, actor);
    const updated = await tx.customerReport.update({
      where: { id },
      data: { status: "RESOLVED", resolution: input.resolution, resolvedById: actor.id, resolvedAt: new Date() },
    });
    await audit(tx, actor, { action: "customer.report_resolved", entity: "CustomerReport", entityId: id, vendorId: report.vendorId, data: { markDefaulter: input.markDefaulter } });
    return updated;
  });
}

import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { prisma } from "../../infra/db/prisma.js";
import { inBackground } from "../../integrations/notify/index.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { applyListingStockChange } from "../branch-stock/branch-stock.service.js";
import type { StockChangeResult } from "../branch-stock/branch-stock.types.js";
import { changeCoins } from "../coins/coins.service.js";
import { nextBillNumber } from "../documents/numbering.js";
import { notifyLowStock } from "../orders/order-events.js";
import { SOLD_STATUSES } from "../orders/order-status.js";
import { PAISE_PER_COIN } from "../pricing/pricing.js";
import { ownerApproval } from "../vendors/owner-pin.service.js";
import { returnAmount, shiftExpected } from "./counter-math.js";
import type { CounterReturnInput, ShiftCloseInput, ShiftOpenInput, PosSummaryQuery } from "./counter-sales.schema.js";

/** Counter records: shifts and cash closing, returns with credit notes, the counter's numbers. */

// ───────────────────────── shifts ─────────────────────────

async function assertBranch(vendorId: string, branchId: string) {
  const branch = await prisma.branch.findFirst({ where: { id: branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
}

export async function currentShift(vendorId: string, branchId: string, series?: string) {
  await assertBranch(vendorId, branchId);
  return prisma.counterShift.findFirst({ where: { vendorId, branchId, series: series ?? null, closedAt: null }, orderBy: { openedAt: "desc" } });
}

export async function openShift(vendorId: string, input: ShiftOpenInput, actor: AuditActor) {
  if (await currentShift(vendorId, input.branchId, input.series)) throw AppError.conflict("A shift is already open at this counter; close it first");
  return prisma.$transaction(async (tx) => {
    const shift = await tx.counterShift.create({ data: { vendorId, branchId: input.branchId, series: input.series ?? null, openingCash: input.openingCash, openedById: actor.id } });
    await audit(tx, actor, { action: "shift.open", entity: "counter_shift", entityId: shift.id, vendorId, data: { openingCash: input.openingCash, series: input.series ?? null } });
    return shift;
  });
}

/** What a shift took, from the bills, returns and counter pickups made while it was open. */
async function takings(vendorId: string, shift: { branchId: string; series: string | null; openedAt: Date; openingCash: number }, until: Date) {
  const window = { gte: shift.openedAt, lte: until };
  const saleWhere: Prisma.CounterSaleWhereInput = { vendorId, branchId: shift.branchId, createdAt: window, ...(shift.series ? { series: shift.series } : {}) };
  const [payments, refunds, pickups, bills, returns, memberships, orderReturns] = await Promise.all([
    prisma.counterSalePayment.findMany({ where: { sale: saleWhere }, select: { mode: true, amount: true } }),
    prisma.counterReturn.findMany({ where: { vendorId, branchId: shift.branchId, createdAt: window }, select: { refundMode: true, refundTotal: true } }),
    prisma.order.findMany({ where: { vendorId, branchId: shift.branchId, fulfilment: "PICKUP", status: { in: [...SOLD_STATUSES, "RETURNED"] }, deliveredAt: window, paymentMethod: "PAY_AT_SHOP" }, select: { payable: true, paymentReference: true } }),
    prisma.counterSale.count({ where: saleWhere }),
    prisma.counterReturn.count({ where: { vendorId, branchId: shift.branchId, createdAt: window } }),
    prisma.membershipEntry.findMany({
      where: { membership: { vendorId }, branchId: shift.branchId, createdAt: window, type: { in: ["JOIN", "REFUND"] }, mode: { in: ["CASH", "UPI"] }, ...(shift.series ? { series: shift.series } : {}) },
      select: { mode: true, depositDelta: true },
    }),
    // Online orders brought back: a cash refund leaves this drawer.
    prisma.orderReturn.findMany({ where: { vendorId, branchId: shift.branchId, status: "REFUNDED", closedAt: window }, select: { refundMode: true, refundAmount: true } }),
  ]);
  const expected = shiftExpected({
    openingCash: shift.openingCash,
    payments,
    refunds: [
      ...refunds.map((row) => ({ mode: row.refundMode, amount: row.refundTotal })),
      ...orderReturns.map((row) => ({ mode: row.refundMode === "CASH" ? ("CASH" as const) : ("UPI" as const), amount: row.refundAmount })),
    ],
    // Hand-over notes start with how the customer paid.
    pickups: pickups.map((row) => ({ mode: row.paymentReference?.startsWith("UPI") ? "UPI" : "CASH", amount: row.payable })),
    memberships: memberships.map((row) => ({ mode: row.mode === "UPI" ? "UPI" : "CASH", amount: row.depositDelta })),
  });
  return { ...expected, bills, returns: returns + orderReturns.length, pickups: pickups.length };
}

export async function shiftReport(vendorId: string, id: string) {
  const shift = await prisma.counterShift.findFirst({ where: { id, vendorId } });
  if (!shift) throw AppError.notFound("Shift");
  const live = shift.closedAt ? null : await takings(vendorId, shift, new Date());
  return { ...shift, live };
}

/** Z-report: the counted cash against what the system expects; a difference is kept, not hidden. */
export async function closeShift(vendorId: string, id: string, input: ShiftCloseInput, actor: AuditActor) {
  const shift = await prisma.counterShift.findFirst({ where: { id, vendorId, closedAt: null } });
  if (!shift) throw AppError.notFound("Open shift");
  const now = new Date();
  const expected = await takings(vendorId, shift, now);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.counterShift.updateMany({
      where: { id, closedAt: null },
      data: { closedAt: now, closedById: actor.id, expected, expectedCash: expected.expectedCash, countedCash: input.countedCash, difference: input.countedCash - expected.expectedCash, note: input.note },
    });
    if (count === 0) throw AppError.conflict("This shift was closed at the same time");
    await audit(tx, actor, { action: "shift.close", entity: "counter_shift", entityId: id, vendorId, data: { expectedCash: expected.expectedCash, countedCash: input.countedCash, difference: input.countedCash - expected.expectedCash } });
    return tx.counterShift.findUniqueOrThrow({ where: { id } });
  });
}

export function listShifts(vendorId: string, branchId?: string) {
  return prisma.counterShift.findMany({ where: { vendorId, ...(branchId ? { branchId } : {}) }, orderBy: { openedAt: "desc" }, take: 60 });
}

// ───────────────────────── returns ─────────────────────────

/** A bill with what is still returnable on each line. */
export async function returnableBill(vendorId: string, saleId: string) {
  const sale = await prisma.counterSale.findFirst({ where: { id: saleId, vendorId }, include: { items: true } });
  if (!sale) throw AppError.notFound("Bill");
  const done = await prisma.counterReturnItem.groupBy({ by: ["saleItemId"], where: { saleItemId: { in: sale.items.map((item) => item.id) } }, _sum: { quantity: true, amount: true, taxable: true, tax: true } });
  const doneOf = new Map(done.map((row) => [row.saleItemId, { quantity: row._sum.quantity ?? 0, amount: row._sum.amount ?? 0, taxable: row._sum.taxable ?? 0, tax: row._sum.tax ?? 0 }]));
  return {
    sale,
    lines: sale.items
      .filter((item) => item.kind === "ITEM")
      .map((item) => {
        const already = doneOf.get(item.id) ?? { quantity: 0, amount: 0, taxable: 0, tax: 0 };
        return { item, already, returnable: item.quantity - already.quantity };
      }),
  };
}

/** Takes goods back on a counter bill: stock to the batches it left, a credit note, the refund. */
export async function createReturn(vendorId: string, input: CounterReturnInput, actor: AuditActor) {
  const { sale, lines } = await returnableBill(vendorId, input.saleId);
  const vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { id: true, slug: true, billPrefix: true, counterReturnDays: true } });
  // Within the return window staff may exchange on their own. Money back, or any return after the
  // window, is the owner's call: in person, or with the owner's PIN.
  const late = Date.now() > sale.createdAt.getTime() + vendor.counterReturnDays * 86_400_000;
  const approval = late || input.refundMode !== "EXCHANGE" ? await ownerApproval(vendorId, actor, input.ownerPin, late ? `A return after ${vendor.counterReturnDays} days` : "A refund") : null;
  if (input.refundMode === "COINS" && !sale.customerUserId) throw AppError.badRequest("A coins refund needs the customer's GroLo account on the bill");

  const byId = new Map(lines.map((line) => [line.item.id, line]));
  const picked = input.lines.map((row) => {
    const line = byId.get(row.saleItemId);
    if (!line) throw AppError.badRequest("A line is not on this bill");
    const amounts = returnAmount(line.item, line.already, row.quantity);
    if (!amounts) throw AppError.badRequest(`${line.item.productName}: only ${line.returnable} can be returned`);
    return { line, quantity: row.quantity, ...amounts };
  });
  const refundTotal = picked.reduce((sum, row) => sum + row.amount, 0);
  const lowStock: StockChangeResult[] = [];

  const created = await prisma.$transaction(async (tx) => {
    const number = await nextBillNumber(tx, vendor, "CN");
    const credit = await tx.counterReturn.create({
      data: {
        number,
        vendorId,
        branchId: sale.branchId,
        saleId: sale.id,
        reason: input.reason,
        refundMode: input.refundMode,
        refundTotal,
        taxable: picked.reduce((sum, row) => sum + row.taxable, 0),
        cgst: picked.reduce((sum, row) => sum + Math.floor(row.tax / 2), 0),
        sgst: picked.reduce((sum, row) => sum + (row.tax - Math.floor(row.tax / 2)), 0),
        createdById: actor.id,
        items: { create: picked.map((row) => ({ saleItemId: row.line.item.id, quantity: row.quantity, amount: row.amount, taxable: row.taxable, tax: row.tax })) },
      },
    });
    for (const row of picked) {
      if (!row.line.item.listingId) continue;
      // Back to the batches this bill took, like an online return.
      const change = await applyListingStockChange(tx, { listingId: row.line.item.listingId, delta: row.quantity, type: "RETURN", counterSaleId: sale.id, reason: `Credit note ${number}`, actorId: actor.id });
      if (change?.crossedLow) lowStock.push(change);
    }
    let coinsReversed = 0;
    if (sale.customerUserId) {
      // Coins earned on what came back are taken back, never below zero.
      const earnedShare = sale.total > 0 ? Math.floor((sale.coinsEarned * refundTotal) / sale.total) : 0;
      const { coinBalance } = await tx.user.findUniqueOrThrow({ where: { id: sale.customerUserId }, select: { coinBalance: true } });
      coinsReversed = Math.min(earnedShare, coinBalance);
      if (coinsReversed > 0) await changeCoins(tx, { userId: sale.customerUserId, amount: -coinsReversed, type: "REVERSE", counterSaleId: sale.id, note: `Returned on credit note ${number}` });
      if (input.refundMode === "COINS") {
        await changeCoins(tx, { userId: sale.customerUserId, amount: Math.floor(refundTotal / PAISE_PER_COIN), type: "REFUND", counterSaleId: sale.id, note: `Refund for credit note ${number}` });
      }
    }
    await tx.counterReturn.update({ where: { id: credit.id }, data: { coinsReversed } });
    await tx.counterSale.update({ where: { id: sale.id }, data: { returnedTotal: { increment: refundTotal } } });
    await audit(tx, actor, { action: "counter_return.create", entity: "counter_return", entityId: credit.id, vendorId, data: { number, saleNumber: sale.number, refundTotal, refundMode: input.refundMode, reason: input.reason, approvedBy: approval?.approvedBy ?? null, late } });
    return credit;
  });
  inBackground(() => notifyLowStock(vendorId, lowStock));
  return getReturn(vendorId, created.id);
}

export async function getReturn(vendorId: string, id: string) {
  const credit = await prisma.counterReturn.findFirst({ where: { id, vendorId }, include: { items: true } });
  if (!credit) throw AppError.notFound("Credit note");
  const [sale, vendor] = await Promise.all([
    prisma.counterSale.findUnique({ where: { id: credit.saleId }, select: { number: true, createdAt: true, customerName: true, customerPhone: true, items: true } }),
    prisma.vendor.findUnique({ where: { id: vendorId }, select: { shopName: true, address: true, phone: true, gstin: true, gstScheme: true } }),
  ]);
  const saleItem = new Map((sale?.items ?? []).map((item) => [item.id, item]));
  return {
    ...credit,
    sale: sale ? { number: sale.number, createdAt: sale.createdAt, customerName: sale.customerName, customerPhone: sale.customerPhone } : null,
    vendor,
    items: credit.items.map((row) => ({ ...row, productName: saleItem.get(row.saleItemId)?.productName ?? "Item", variantLabel: saleItem.get(row.saleItemId)?.variantLabel ?? "", unit: saleItem.get(row.saleItemId)?.unit ?? "PIECE" })),
  };
}

export async function listReturns(vendorId: string, saleId?: string) {
  return prisma.counterReturn.findMany({ where: { vendorId, ...(saleId ? { saleId } : {}) }, orderBy: { createdAt: "desc" }, take: 100 });
}

// ───────────────────────── the counter's numbers ─────────────────────────

/** POS dashboard for a period: counter sales by payment, discounts, GST, returns, pickups, online. */
export async function posSummary(scope: { vendorId?: string }, query: PosSummaryQuery) {
  const range = { gte: query.from, lte: query.to };
  const vendorFilter = scope.vendorId ?? query.vendorId;
  const sale: Prisma.CounterSaleWhereInput = { createdAt: range, ...(vendorFilter ? { vendorId: vendorFilter } : {}), ...(query.branchId ? { branchId: query.branchId } : {}) };
  const [totals, payments, returns, pickups, online, top] = await Promise.all([
    prisma.counterSale.aggregate({ where: sale, _count: true, _sum: { total: true, itemsGross: true, lineDiscount: true, billDiscount: true, extrasTotal: true, cgst: true, sgst: true, coinsUsed: true, coinsEarned: true } }),
    prisma.counterSalePayment.groupBy({ by: ["mode"], where: { sale }, _sum: { amount: true } }),
    prisma.counterReturn.aggregate({ where: { createdAt: range, ...(vendorFilter ? { vendorId: vendorFilter } : {}), ...(query.branchId ? { branchId: query.branchId } : {}) }, _count: true, _sum: { refundTotal: true, cgst: true, sgst: true } }),
    prisma.order.aggregate({ where: { fulfilment: "PICKUP", status: "DELIVERED", deliveredAt: range, ...(vendorFilter ? { vendorId: vendorFilter } : {}), ...(query.branchId ? { branchId: query.branchId } : {}) }, _count: true, _sum: { payable: true } }),
    prisma.order.aggregate({ where: { fulfilment: "DELIVERY", status: "DELIVERED", deliveredAt: range, ...(vendorFilter ? { vendorId: vendorFilter } : {}), ...(query.branchId ? { branchId: query.branchId } : {}) }, _count: true, _sum: { payable: true } }),
    prisma.counterSaleItem.groupBy({ by: ["productName", "variantLabel", "unit"], where: { kind: "ITEM", sale }, _sum: { quantity: true, lineTotal: true }, orderBy: { _sum: { lineTotal: "desc" } }, take: 10 }),
  ]);
  const sums = totals._sum;
  return {
    counter: {
      bills: totals._count,
      sales: sums.total ?? 0,
      itemsGross: sums.itemsGross ?? 0,
      discounts: (sums.lineDiscount ?? 0) + (sums.billDiscount ?? 0),
      extras: sums.extrasTotal ?? 0,
      gst: (sums.cgst ?? 0) + (sums.sgst ?? 0),
      coinsUsed: sums.coinsUsed ?? 0,
      coinsEarned: sums.coinsEarned ?? 0,
      byPayment: Object.fromEntries(payments.map((row) => [row.mode, row._sum.amount ?? 0])),
    },
    returns: { count: returns._count, refunded: returns._sum.refundTotal ?? 0, gst: (returns._sum.cgst ?? 0) + (returns._sum.sgst ?? 0) },
    pickups: { count: pickups._count, value: pickups._sum.payable ?? 0 },
    online: { count: online._count, value: online._sum.payable ?? 0 },
    netSales: (sums.total ?? 0) - (returns._sum.refundTotal ?? 0),
    topItems: top.map((row) => ({ product: `${row.productName}${row.variantLabel && row.variantLabel !== "Default" ? ` (${row.variantLabel})` : ""}`, unit: row.unit, quantity: row._sum.quantity ?? 0, sales: row._sum.lineTotal ?? 0 })),
  };
}

import { AppError } from "../../shared/errors/app-error.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { inBackground } from "../../integrations/notify/index.js";
import { audit } from "../audit/audit.service.js";
import { ownerApproval } from "../vendors/owner-pin.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { lockListings, receiveBatchIn, removeStockIn, writeOffBatchIn } from "../branch-stock/branch-stock.service.js";
import type { StockChangeResult } from "../branch-stock/branch-stock.types.js";
import { notifyLowStock } from "../orders/order-events.js";
import type { LinkBarcodeInput, StockInInput, StockOutInput } from "./counter-sales.schema.js";

/** Counter stock in and stock out: many lines, one transaction, so a scan session lands whole or not at all. */

const reasonText: Record<StockOutInput["reason"], string> = {
  DAMAGED: "Damaged",
  EXPIRED: "Expired",
  OWN_USE: "Own use",
  SUPPLIER_RETURN: "Returned to supplier",
  OTHER: "Removed",
};

async function assertBranchListings(db: Db, vendorId: string, branchId: string, listingIds: string[]) {
  const branch = await db.branch.findFirst({ where: { id: branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
  const unique = [...new Set(listingIds)];
  const found = await db.branchVariantStock.count({ where: { id: { in: unique }, branchId } });
  if (found !== unique.length) throw AppError.badRequest("A line is not an item of this shop");
}

/** Prefixes a failure with its line, so the counter can point at the row to fix. */
async function onLine<T>(index: number, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError) throw new AppError(error.code, `Line ${index + 1}: ${error.message}`, { line: index, cause: error.details ?? null });
    throw error;
  }
}

export async function stockIn(vendorId: string, input: StockInInput, actor: AuditActor) {
  return prisma.$transaction(async (tx) => {
    await assertBranchListings(tx, vendorId, input.branchId, input.lines.map((line) => line.listingId));
    await lockListings(tx, input.lines.map((line) => line.listingId));
    const received = [];
    for (const [index, { listingId, ...line }] of input.lines.entries()) {
      const result = await onLine(index, () =>
        receiveBatchIn(tx, vendorId, listingId, { ...line, supplier: line.supplier ?? input.supplier, invoiceNo: line.invoiceNo ?? input.invoiceNo, note: line.note ?? input.note }, actor),
      );
      received.push({ listingId, batchId: result.batch.id, quantity: line.quantity, stock: result.stock });
    }
    await audit(tx, actor, { action: "stock.in", entity: "branch", entityId: input.branchId, vendorId, data: { supplier: input.supplier ?? null, invoiceNo: input.invoiceNo ?? null, lines: input.lines.length } });
    return { lines: received };
  });
}

export async function stockOut(vendorId: string, input: StockOutInput, actor: AuditActor) {
  await ownerApproval(vendorId, actor, input.ownerPin, "Removing stock");
  const lowStock: StockChangeResult[] = [];
  const result = await prisma.$transaction(async (tx) => {
    await assertBranchListings(tx, vendorId, input.branchId, input.lines.map((line) => line.listingId));
    await lockListings(tx, input.lines.map((line) => line.listingId));
    const reason = input.note ? `${reasonText[input.reason]}: ${input.note}` : reasonText[input.reason];
    const removed = [];
    let loss = 0;
    let lossKnown = true;
    for (const [index, line] of input.lines.entries()) {
      const done = await onLine(index, async () => {
        if (line.batchId) {
          const written = await writeOffBatchIn(tx, vendorId, line.listingId, line.batchId, { quantity: line.quantity, reason }, actor);
          return { stock: written.stock, loss: written.loss };
        }
        const taken = await removeStockIn(tx, vendorId, line.listingId, line.quantity, reason, actor);
        if (taken.change?.crossedLow) lowStock.push(taken.change);
        return { stock: taken.stock, loss: taken.loss };
      });
      if (done.loss === null) lossKnown = false;
      else loss += done.loss;
      removed.push({ listingId: line.listingId, quantity: line.quantity, stock: done.stock, loss: done.loss });
    }
    return { lines: removed, loss, lossKnown };
  });
  inBackground(() => notifyLowStock(vendorId, lowStock));
  return result;
}

export async function linkBarcode(vendorId: string, input: LinkBarcodeInput, actor: AuditActor) {
  return prisma.$transaction(async (tx) => {
    const listing = await tx.branchVariantStock.findFirst({ where: { id: input.listingId, branchId: input.branchId, branch: { vendorId } }, select: { id: true, barcode: true } });
    if (!listing) throw AppError.notFound("Listing");
    const taken = await tx.branchVariantStock.findFirst({ where: { branchId: input.branchId, barcode: input.code, id: { not: listing.id } }, select: { id: true } });
    if (taken) throw AppError.conflict("This code is already linked to another item of this shop");
    await tx.branchVariantStock.update({ where: { id: listing.id }, data: { barcode: input.code } });
    await audit(tx, actor, { action: "listing.barcode", entity: "listing", entityId: listing.id, vendorId, data: { code: input.code, previous: listing.barcode } });
    return { listingId: listing.id, barcode: input.code };
  });
}

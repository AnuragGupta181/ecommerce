import type { Prisma } from "../../generated/prisma/client.js";

import { AppError } from "../../shared/errors/app-error.js";
import { pageMeta, toSkipTake, type PaginationQuery } from "../../shared/utils/pagination.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { audit } from "../audit/audit.service.js";
import { ownerApproval } from "../vendors/owner-pin.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { amountFor, batchTerms, currentOffer, withinMrp } from "../pricing/pricing.js";
import type { PriceTier } from "../pricing/pricing.types.js";
import { addDays, todayIST } from "../pricing/subscription.js";
import { fromDbDate, toDbDate } from "../subscriptions/subscription-dates.js";
import type { BatchListQuery, BatchPriceInput, BatchReceiveInput, BatchRecallInput, BatchWriteOffInput, ListingStockQuery, StockAdjustInput } from "./branch-stock.schema.js";
import type { ListingStockChange, StockChangeResult } from "./branch-stock.types.js";
import { batchCostTotal, daysUntil, fefoOrder, isExpiredOn, outstandingByBatch, planReturn, planTake, type SellableBatch } from "./fefo.js";
import { searchProductIds } from "../search/search-index.service.js";

/**
 * The only place a listing's stock changes. Online orders, cancellations, returns,
 * subscription drops and counter bills all come through here, as do the vendor's
 * manual corrections, so every unit is accounted for in BranchStockMovement.
 *
 * Stock is held in batches (StockBatch). The listing's `stock` column is the sum of its ACTIVE
 * batches and every function here changes both in the same transaction, under the listing's
 * row lock. See docs/adr/0003-stock-batches.md.
 */

/** Row lock on the listing. Every stock or batch write takes it first, so they run one at a time per listing. */
export async function lockListing(db: Db, listingId: string) {
  // A no-op update takes the same row lock as SELECT ... FOR UPDATE, without raw SQL that would
  // miss the connection's schema.
  const { count } = await db.branchVariantStock.updateMany({ where: { id: listingId }, data: { stock: { increment: 0 } } });
  if (count === 0) throw AppError.notFound("Listing");
}

/**
 * Locks several listings in id order, so two checkouts sharing items can never deadlock. Checkout
 * takes these before pricing, so the batches it priced are the batches the sale then takes.
 */
export async function lockListings(db: Db, listingIds: string[]) {
  for (const id of [...new Set(listingIds)].sort()) await lockListing(db, id);
}

const batchTermsSelect = { costPrice: true, salePrice: true, mrp: true } as const;
type BatchCostAndTerms = { costPrice: number | null; salePrice: number | null; mrp: number | null };
type BatchPart = BatchCostAndTerms & { batchId: string; batchDelta: number; sellable: boolean };

const toSellable = (batch: { id: string; qtyLeft: number; expiryDate: Date | null; receivedAt: Date }): SellableBatch => ({
  id: batch.id,
  qtyLeft: batch.qtyLeft,
  expiryDate: batch.expiryDate ? fromDbDate(batch.expiryDate) : null,
  receivedAt: batch.receivedAt,
});

async function takeFromBatches(db: Db, listingId: string, quantity: number): Promise<BatchPart[]> {
  const batches = await db.stockBatch.findMany({
    where: { branchStockId: listingId, status: "ACTIVE", qtyLeft: { gt: 0 } },
    select: { id: true, qtyLeft: true, expiryDate: true, receivedAt: true, ...batchTermsSelect },
  });
  const byId = new Map(batches.map((batch) => [batch.id, batch]));
  const plan = planTake(batches.map(toSellable), quantity, todayIST());
  // The listing count can still include batches past expiry that the daily job has not retired yet.
  if (!plan) throw new AppError("OUT_OF_STOCK", "Not enough stock", { listingId });
  for (const take of plan) {
    await db.stockBatch.update({ where: { id: take.batchId }, data: { qtyLeft: { decrement: take.quantity } } });
  }
  return plan.map((take) => {
    const batch = byId.get(take.batchId)!;
    return { batchId: take.batchId, batchDelta: -take.quantity, sellable: true, costPrice: batch.costPrice, salePrice: batch.salePrice, mrp: batch.mrp };
  });
}

/** Perishable goods must come in as a batch with an expiry date, never as a bare count. */
async function assertNoExpiryNeeded(db: Db, listingId: string) {
  const listing = await db.branchVariantStock.findUniqueOrThrow({ where: { id: listingId }, select: { variant: { select: { product: { select: { tracksExpiry: true } } } } } });
  if (listing.variant.product.tracksExpiry) throw AppError.badRequest("This product needs an expiry date on every batch. Receive the stock as a batch instead.");
}

/**
 * Cancelled and returned units go back to the batches they were sold from, so cost and expiry
 * stay true. Anything else (restock, opening stock, a return no batch is owed) becomes a new batch.
 */
async function putIntoBatches(db: Db, change: ListingStockChange, costPrice: number | null): Promise<BatchPart[]> {
  const parts: BatchPart[] = [];
  let rest = change.delta;
  const source = change.orderId
    ? { orderId: change.orderId }
    : change.subscriptionDeliveryId
      ? { subscriptionDeliveryId: change.subscriptionDeliveryId }
      : change.counterSaleId
        ? { counterSaleId: change.counterSaleId }
        : null;
  if (source && (change.type === "CANCEL" || change.type === "RETURN")) {
    const moves = await db.branchStockMovement.findMany({
      where: { branchStockId: change.listingId, ...source, batchId: { not: null } },
      orderBy: { createdAt: "asc" },
      select: { batchId: true, batchDelta: true },
    });
    const owed = outstandingByBatch(moves.flatMap((move) => (move.batchId && move.batchDelta !== null ? [{ batchId: move.batchId, batchDelta: move.batchDelta }] : [])));
    const plan = planReturn(owed, rest);
    for (const put of plan.puts) {
      const batch = await db.stockBatch.update({ where: { id: put.batchId }, data: { qtyLeft: { increment: put.quantity } }, select: { status: true, ...batchTermsSelect } });
      // A return into an expired or held batch is counted but not put back on sale.
      parts.push({ batchId: put.batchId, batchDelta: put.quantity, sellable: batch.status === "ACTIVE", costPrice: batch.costPrice, salePrice: batch.salePrice, mrp: batch.mrp });
    }
    rest = plan.rest;
  }
  if (rest > 0) {
    if (change.type === "IN" || change.type === "SET") await assertNoExpiryNeeded(db, change.listingId);
    const batch = await db.stockBatch.create({
      data: { branchStockId: change.listingId, qtyReceived: rest, qtyLeft: rest, costPrice, note: change.reason ?? null, createdById: change.actorId ?? null },
    });
    parts.push({ batchId: batch.id, batchDelta: rest, sellable: true, costPrice, salePrice: null, mrp: null });
  }
  return parts;
}

export async function applyListingStockChange(db: Db, change: ListingStockChange): Promise<StockChangeResult | null> {
  if (change.delta === 0) return null;
  await lockListing(db, change.listingId);
  const listing = await db.branchVariantStock.findUniqueOrThrow({
    where: { id: change.listingId },
    select: { stock: true, lowStockThreshold: true, costPrice: true, price: true, mrp: true },
  });
  if (listing.stock + change.delta < 0) throw new AppError("OUT_OF_STOCK", "Not enough stock", { listingId: change.listingId });

  const parts = change.delta < 0 ? await takeFromBatches(db, change.listingId, -change.delta) : await putIntoBatches(db, change, listing.costPrice);
  const sellableDelta = parts.reduce((sum, part) => sum + (part.sellable ? part.batchDelta : 0), 0);
  const stockAfter = listing.stock + sellableDelta;
  if (sellableDelta !== 0) {
    await db.branchVariantStock.update({ where: { id: change.listingId }, data: { stock: { increment: sellableDelta } } });
  }
  let running = listing.stock;
  await db.branchStockMovement.createMany({
    data: parts.map((part) => {
      const quantity = part.sellable ? part.batchDelta : 0;
      running += quantity;
      return {
        branchStockId: change.listingId,
        type: change.type,
        quantity,
        stockAfter: running,
        batchId: part.batchId,
        batchDelta: part.batchDelta,
        reason: change.reason,
        orderId: change.orderId,
        subscriptionDeliveryId: change.subscriptionDeliveryId,
        counterSaleId: change.counterSaleId,
        createdById: change.actorId,
      };
    }),
  });
  await refreshOffer(db, change.listingId);
  return {
    listingId: change.listingId,
    stockAfter,
    lowStockThreshold: listing.lowStockThreshold,
    crossedLow: sellableDelta < 0 && listing.stock > listing.lowStockThreshold && stockAfter <= listing.lowStockThreshold,
    batches: parts.map((part) => {
      const terms = batchTerms(part, listing);
      return { batchId: part.batchId, quantity: Math.abs(part.batchDelta), costPrice: part.costPrice, unitPrice: terms.price, unitMrp: terms.mrp };
    }),
  };
}

/** Sellable stock of each listing as price tiers, in sell order (FEFO, expired batches skipped). */
export async function sellableTiers(db: Db, listings: { id: string; price: number; mrp: number }[]): Promise<Map<string, PriceTier[]>> {
  const batches = await db.stockBatch.findMany({
    where: { branchStockId: { in: listings.map((listing) => listing.id) }, status: "ACTIVE", qtyLeft: { gt: 0 } },
    select: { id: true, branchStockId: true, qtyLeft: true, expiryDate: true, receivedAt: true, salePrice: true, mrp: true },
  });
  const today = todayIST();
  const listingById = new Map(listings.map((listing) => [listing.id, listing]));
  const tiers = new Map<string, PriceTier[]>(listings.map((listing) => [listing.id, []]));
  for (const batch of batches.filter((row) => !isExpiredOn(row.expiryDate ? fromDbDate(row.expiryDate) : null, today)).sort((a, b) => fefoOrder(toSellable(a), toSellable(b)))) {
    const terms = batchTerms(batch, listingById.get(batch.branchStockId)!);
    tiers.get(batch.branchStockId)!.push({ quantity: batch.qtyLeft, ...terms });
  }
  return tiers;
}

/**
 * Keeps the listing's denormalised offer (offerPrice, offerMrp, offerQty) in step with its first
 * sellable batch, and the product's catalog price with it. Writes only when something changed.
 */
export async function refreshOffer(db: Db, listingId: string) {
  const listing = await db.branchVariantStock.findUniqueOrThrow({
    where: { id: listingId },
    select: { id: true, price: true, mrp: true, offerPrice: true, offerMrp: true, offerQty: true, variant: { select: { productId: true } } },
  });
  const tiers = (await sellableTiers(db, [listing])).get(listingId) ?? [];
  const offer = currentOffer(tiers, listing);
  const next = { offerPrice: offer?.price ?? null, offerMrp: offer?.mrp ?? null, offerQty: offer?.quantity ?? 0 };
  if (next.offerPrice === listing.offerPrice && next.offerMrp === listing.offerMrp && next.offerQty === listing.offerQty) return;
  await db.branchVariantStock.update({ where: { id: listingId }, data: next });
  if (next.offerPrice !== listing.offerPrice || next.offerMrp !== listing.offerMrp) await syncProductPricing(db, listing.variant.productId);
}

/** A vendor's own listing, or 404 (vendors never see each other's stock). */
export async function vendorListing(db: Db, vendorId: string, listingId: string) {
  const listing = await db.branchVariantStock.findFirst({ where: { id: listingId, branch: { vendorId } } });
  if (!listing) throw AppError.notFound("Listing");
  return listing;
}

/** Manual correction by the vendor (restock, damage, in-shop sale without a bill). */
export async function adjustListingStock(vendorId: string, listingId: string, input: StockAdjustInput, actor: AuditActor) {
  // Taking stock away (or overwriting the count) is the owner's call; adding stock is not.
  if (input.mode !== "IN") await ownerApproval(vendorId, actor, input.ownerPin, "Removing or recounting stock");
  return prisma.$transaction(async (tx) => {
    await vendorListing(tx, vendorId, listingId);
    await lockListing(tx, listingId);
    // Read under the lock, so SET lands on exactly the count the vendor typed.
    const { stock } = await tx.branchVariantStock.findUniqueOrThrow({ where: { id: listingId }, select: { stock: true } });
    const delta = input.mode === "IN" ? input.quantity : input.mode === "OUT" ? -input.quantity : input.quantity - stock;
    if (delta === 0) return { stock, crossedLow: false };
    const change = await applyListingStockChange(tx, { listingId, delta, type: input.mode, reason: input.reason, actorId: actor.id });
    await audit(tx, actor, { action: "stock.adjust", entity: "listing", entityId: listingId, vendorId, data: { mode: input.mode, quantity: input.quantity, delta, reason: input.reason } });
    return { stock: change?.stockAfter ?? stock, crossedLow: false };
  });
}

type BatchRecord = Prisma.StockBatchGetPayload<object>;

export function toBatchRow(batch: BatchRecord, { includeCost }: { includeCost: boolean }) {
  const expiryDate = batch.expiryDate ? fromDbDate(batch.expiryDate) : null;
  return {
    id: batch.id,
    batchNo: batch.batchNo,
    mfgDate: batch.mfgDate ? fromDbDate(batch.mfgDate) : null,
    expiryDate,
    isExpired: isExpiredOn(expiryDate, todayIST()),
    costPrice: includeCost ? batch.costPrice : undefined,
    mrp: batch.mrp,
    salePrice: batch.salePrice,
    qtyReceived: batch.qtyReceived,
    qtyLeft: batch.qtyLeft,
    status: batch.status,
    supplier: batch.supplier,
    invoiceNo: batch.invoiceNo,
    note: batch.note,
    receivedAt: batch.receivedAt,
  };
}

const rupeesText = (paise: number) => `₹${(paise / 100).toFixed(paise % 100 === 0 ? 0 : 2)}`;

/** Selling a batch above its printed MRP is illegal, so a batch whose price would exceed it cannot be on sale. */
function assertBatchWithinMrp(batch: { batchNo?: string | null; salePrice: number | null; mrp: number | null }, listing: { price: number; mrp: number }) {
  const terms = batchTerms(batch, listing);
  if (!withinMrp(terms)) {
    const name = batch.batchNo ? `Batch ${batch.batchNo}` : "This batch";
    throw AppError.badRequest(`${name} has an MRP of ${rupeesText(terms.mrp)} but would sell at ${rupeesText(terms.price)}. Set an offer price on the batch, lower the listing price, or keep it on hold.`);
  }
}

/** A new listing price or MRP must stay within the MRP of every batch on sale that has no offer of its own. */
export async function assertListingFitsBatches(db: Db, listingId: string, listing: { price: number; mrp: number }) {
  const batches = await db.stockBatch.findMany({ where: { branchStockId: listingId, status: "ACTIVE", qtyLeft: { gt: 0 } }, select: { batchNo: true, salePrice: true, mrp: true } });
  for (const batch of batches) assertBatchWithinMrp(batch, listing);
}

export async function receiveBatch(vendorId: string, listingId: string, input: BatchReceiveInput, actor: AuditActor) {
  return prisma.$transaction((tx) => receiveBatchIn(tx, vendorId, listingId, input, actor));
}

/** Receives one batch inside the caller's transaction (the POS stock-in takes a whole invoice at once). */
export async function receiveBatchIn(tx: Db, vendorId: string, listingId: string, input: BatchReceiveInput, actor: AuditActor) {
  if (input.expiryDate && isExpiredOn(input.expiryDate, todayIST())) throw AppError.badRequest("This batch is already past its expiry date");
  await vendorListing(tx, vendorId, listingId);
  if (!input.expiryDate) await assertNoExpiryNeeded(tx, listingId);
  await lockListing(tx, listingId);
  const listing = await tx.branchVariantStock.findUniqueOrThrow({ where: { id: listingId }, select: { price: true, mrp: true, costPrice: true } });
  if (!input.hold) assertBatchWithinMrp({ batchNo: input.batchNo, salePrice: input.salePrice ?? null, mrp: input.mrp ?? null }, listing);
  const batch = await tx.stockBatch.create({
    data: {
      branchStockId: listingId,
      batchNo: input.batchNo,
      mfgDate: input.mfgDate ? toDbDate(input.mfgDate) : null,
      expiryDate: input.expiryDate ? toDbDate(input.expiryDate) : null,
      costPrice: input.costPrice ?? listing.costPrice,
      mrp: input.mrp,
      salePrice: input.salePrice,
      qtyReceived: input.quantity,
      qtyLeft: input.quantity,
      status: input.hold ? "ON_HOLD" : "ACTIVE",
      supplier: input.supplier,
      invoiceNo: input.invoiceNo,
      note: input.note,
      createdById: actor.id,
    },
  });
  const sellable = input.hold ? 0 : input.quantity;
  const after = await tx.branchVariantStock.update({ where: { id: listingId }, data: { stock: { increment: sellable } }, select: { stock: true } });
  await tx.branchStockMovement.create({
    data: {
      branchStockId: listingId,
      type: "IN",
      quantity: sellable,
      stockAfter: after.stock,
      batchId: batch.id,
      batchDelta: input.quantity,
      reason: input.note ?? (input.hold ? "Received batch, on hold" : "Received batch"),
      createdById: actor.id,
    },
  });
  await audit(tx, actor, {
    action: "stock.batch.receive",
    entity: "stock_batch",
    entityId: batch.id,
    vendorId,
    data: { listingId, quantity: input.quantity, batchNo: input.batchNo ?? null, expiryDate: input.expiryDate ?? null, costPrice: batch.costPrice, salePrice: batch.salePrice, hold: input.hold },
  });
  await refreshOffer(tx, listingId);
  return { batch: toBatchRow(batch, { includeCost: true }), stock: after.stock };
}

/**
 * Removes units for good, first expiry first, from what is on sale (damage, own use, a return to
 * the supplier). Returns the loss at batch cost; null when a batch has no cost.
 */
export async function removeStockIn(tx: Db, vendorId: string, listingId: string, quantity: number, reason: string, actor: AuditActor) {
  await vendorListing(tx, vendorId, listingId);
  const change = await applyListingStockChange(tx, { listingId, delta: -quantity, type: "WRITE_OFF", reason, actorId: actor.id });
  const unit = await listingUnit(tx, listingId);
  const loss = batchCostTotal(change?.batches ?? [], unit);
  await audit(tx, actor, { action: "stock.write_off", entity: "listing", entityId: listingId, vendorId, data: { quantity, reason, loss, batches: (change?.batches ?? []).map((split) => ({ batchId: split.batchId, quantity: split.quantity })) } });
  return { stock: change?.stockAfter ?? 0, loss, crossedLow: change?.crossedLow ?? false, change };
}

/** Takes a batch off sale (it stays counted) or puts a held batch on sale. */
export async function setBatchHold(vendorId: string, listingId: string, batchId: string, hold: boolean, actor: AuditActor) {
  return prisma.$transaction(async (tx) => {
    await vendorListing(tx, vendorId, listingId);
    await lockListing(tx, listingId);
    const batch = await tx.stockBatch.findFirst({ where: { id: batchId, branchStockId: listingId } });
    if (!batch) throw AppError.notFound("Batch");
    if (hold && batch.status !== "ACTIVE") throw AppError.badRequest("Only a batch that is on sale can be put on hold");
    if (!hold) {
      if (batch.status !== "ON_HOLD") throw AppError.badRequest("This batch is not on hold");
      if (isExpiredOn(batch.expiryDate ? fromDbDate(batch.expiryDate) : null, todayIST())) throw AppError.badRequest("This batch is past its expiry date");
      const listing = await tx.branchVariantStock.findUniqueOrThrow({ where: { id: listingId }, select: { price: true, mrp: true } });
      assertBatchWithinMrp(batch, listing);
    }
    const updated = await tx.stockBatch.update({ where: { id: batchId }, data: { status: hold ? "ON_HOLD" : "ACTIVE" } });
    const delta = hold ? -batch.qtyLeft : batch.qtyLeft;
    const after = await tx.branchVariantStock.update({ where: { id: listingId }, data: { stock: { increment: delta } }, select: { stock: true } });
    await tx.branchStockMovement.create({
      data: {
        branchStockId: listingId,
        type: hold ? "HOLD" : "RELEASE",
        quantity: delta,
        stockAfter: after.stock,
        batchId,
        batchDelta: 0,
        reason: hold ? "Batch put on hold" : "Batch released for sale",
        createdById: actor.id,
      },
    });
    await audit(tx, actor, { action: hold ? "stock.batch.hold" : "stock.batch.release", entity: "stock_batch", entityId: batchId, vendorId, data: { listingId, quantity: batch.qtyLeft } });
    await refreshOffer(tx, listingId);
    return { batch: toBatchRow(updated, { includeCost: true }), stock: after.stock };
  });
}

/** Sets or clears a batch's offer price (and its printed MRP). Customers see it once the batch is next to sell. */
export async function setBatchPrice(vendorId: string, listingId: string, batchId: string, input: BatchPriceInput, actor: AuditActor) {
  return prisma.$transaction(async (tx) => {
    await vendorListing(tx, vendorId, listingId);
    await lockListing(tx, listingId);
    const batch = await tx.stockBatch.findFirst({ where: { id: batchId, branchStockId: listingId } });
    if (!batch) throw AppError.notFound("Batch");
    if (batch.status !== "ACTIVE" && batch.status !== "ON_HOLD") throw AppError.badRequest(`This batch is ${batch.status.toLowerCase()} and cannot be sold`);
    const next = {
      salePrice: input.salePrice === undefined ? batch.salePrice : input.salePrice,
      mrp: input.mrp === undefined ? batch.mrp : input.mrp,
    };
    const listing = await tx.branchVariantStock.findUniqueOrThrow({ where: { id: listingId }, select: { price: true, mrp: true } });
    if (batch.status === "ACTIVE" || next.salePrice !== null) assertBatchWithinMrp({ batchNo: batch.batchNo, ...next }, listing);
    const updated = await tx.stockBatch.update({ where: { id: batchId }, data: next });
    await audit(tx, actor, {
      action: "stock.batch.price",
      entity: "stock_batch",
      entityId: batchId,
      vendorId,
      data: { listingId, salePrice: next.salePrice, mrp: next.mrp, previousSalePrice: batch.salePrice, previousMrp: batch.mrp },
    });
    await refreshOffer(tx, listingId);
    return toBatchRow(updated, { includeCost: true });
  });
}

/** Loose goods count grams and price per kg; everything else counts pieces. */
export async function listingUnit(db: Db, listingId: string) {
  const listing = await db.branchVariantStock.findUniqueOrThrow({ where: { id: listingId }, select: { variant: { select: { unit: true } } } });
  return listing.variant.unit;
}

/** A vendor's batch under the listing's lock, or 404. */
async function lockedVendorBatch(tx: Db, vendorId: string, listingId: string, batchId: string) {
  await vendorListing(tx, vendorId, listingId);
  await lockListing(tx, listingId);
  const batch = await tx.stockBatch.findFirst({ where: { id: batchId, branchStockId: listingId } });
  if (!batch) throw AppError.notFound("Batch");
  return batch;
}

/** Units leave for good: expired, damaged, sent back to the supplier. The loss is valued at the batch's cost. */
export async function writeOffBatch(vendorId: string, listingId: string, batchId: string, input: BatchWriteOffInput, actor: AuditActor) {
  await ownerApproval(vendorId, actor, input.ownerPin, "A write-off");
  return prisma.$transaction((tx) => writeOffBatchIn(tx, vendorId, listingId, batchId, input, actor));
}

export async function writeOffBatchIn(tx: Db, vendorId: string, listingId: string, batchId: string, input: BatchWriteOffInput, actor: AuditActor) {
  const batch = await lockedVendorBatch(tx, vendorId, listingId, batchId);
  const quantity = input.quantity ?? batch.qtyLeft;
  if (quantity === 0 || quantity > batch.qtyLeft) throw AppError.badRequest(`This batch has ${batch.qtyLeft} left`);
  const sellable = batch.status === "ACTIVE" ? -quantity : 0;
  const updated = await tx.stockBatch.update({ where: { id: batchId }, data: { qtyLeft: { decrement: quantity } } });
  const after = await tx.branchVariantStock.update({ where: { id: listingId }, data: { stock: { increment: sellable } }, select: { stock: true } });
  await tx.branchStockMovement.create({
    data: { branchStockId: listingId, type: "WRITE_OFF", quantity: sellable, stockAfter: after.stock, batchId, batchDelta: -quantity, reason: input.reason, createdById: actor.id },
  });
  const unit = await listingUnit(tx, listingId);
  const loss = batch.costPrice === null ? null : amountFor(batch.costPrice, quantity, unit);
  await audit(tx, actor, { action: "stock.batch.write_off", entity: "stock_batch", entityId: batchId, vendorId, data: { listingId, quantity, reason: input.reason, loss } });
  await refreshOffer(tx, listingId);
  return { batch: toBatchRow(updated, { includeCost: true }), stock: after.stock, loss };
}

/** Orders that received units of a batch, newest first, so the shop can reach the customers. */
export async function batchOrders(vendorId: string, listingId: string, batchId: string) {
  const batch = await prisma.stockBatch.findFirst({ where: { id: batchId, branchStockId: listingId, branchStock: { branch: { vendorId } } }, select: { id: true } });
  if (!batch) throw AppError.notFound("Batch");
  const rows = await prisma.orderItemBatch.findMany({
    where: { batchId },
    select: {
      quantity: true,
      orderItem: { select: { order: { select: { id: true, orderNumber: true, status: true, createdAt: true, shippingAddress: true, user: { select: { name: true, phone: true } } } } } },
    },
  });
  const byOrder = new Map<string, { orderId: string; orderNumber: string; status: string; placedAt: Date; customer: string; phone: string | null; quantity: number }>();
  for (const row of rows) {
    const order = row.orderItem.order;
    const entry = byOrder.get(order.id) ?? { orderId: order.id, orderNumber: order.orderNumber, status: order.status, placedAt: order.createdAt, customer: order.user.name, phone: order.user.phone, quantity: 0 };
    entry.quantity += row.quantity;
    byOrder.set(order.id, entry);
  }
  return [...byOrder.values()].sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime());
}

/** Withdraws a batch for a safety or quality problem and lists the orders that got it. */
export async function recallBatch(vendorId: string, listingId: string, batchId: string, input: BatchRecallInput, actor: AuditActor) {
  const result = await prisma.$transaction(async (tx) => {
    const batch = await lockedVendorBatch(tx, vendorId, listingId, batchId);
    if (batch.status === "RECALLED") throw AppError.badRequest("This batch is already recalled");
    const sellable = batch.status === "ACTIVE" ? -batch.qtyLeft : 0;
    const updated = await tx.stockBatch.update({ where: { id: batchId }, data: { status: "RECALLED" } });
    const after = await tx.branchVariantStock.update({ where: { id: listingId }, data: { stock: { increment: sellable } }, select: { stock: true } });
    await tx.branchStockMovement.create({
      data: { branchStockId: listingId, type: "RECALL", quantity: sellable, stockAfter: after.stock, batchId, batchDelta: 0, reason: input.reason, createdById: actor.id },
    });
    await audit(tx, actor, { action: "stock.batch.recall", entity: "stock_batch", entityId: batchId, vendorId, data: { listingId, reason: input.reason, quantity: batch.qtyLeft, previousStatus: batch.status } });
    await refreshOffer(tx, listingId);
    return { batch: toBatchRow(updated, { includeCost: true }), stock: after.stock };
  });
  return { ...result, orders: await batchOrders(vendorId, listingId, batchId) };
}

/**
 * Daily job: batches past their expiry day leave sale and become EXPIRED. Units stay counted (and
 * valued) until the vendor writes them off, so the shop sees what to pull from the shelf.
 * Returns what each vendor lost from sale, for the morning email.
 */
export async function expireBatches(today = todayIST()) {
  const due = await prisma.stockBatch.findMany({
    where: { status: { in: ["ACTIVE", "ON_HOLD"] }, expiryDate: { lt: toDbDate(today) } },
    select: { id: true, branchStockId: true },
  });
  const expired: { vendorId: string; listingId: string; batchNo: string | null; expiryDate: string; quantity: number }[] = [];
  for (const row of due) {
    // One transaction per batch: a failure leaves the others done, and the next run retries it.
    const done = await prisma.$transaction(async (tx) => {
      await lockListing(tx, row.branchStockId);
      const batch = await tx.stockBatch.findUnique({ where: { id: row.id }, include: { branchStock: { select: { branch: { select: { vendorId: true } } } } } });
      if (!batch || (batch.status !== "ACTIVE" && batch.status !== "ON_HOLD") || !batch.expiryDate || !isExpiredOn(fromDbDate(batch.expiryDate), today)) return null;
      const sellable = batch.status === "ACTIVE" ? -batch.qtyLeft : 0;
      await tx.stockBatch.update({ where: { id: batch.id }, data: { status: "EXPIRED" } });
      const after = await tx.branchVariantStock.update({ where: { id: batch.branchStockId }, data: { stock: { increment: sellable } }, select: { stock: true } });
      await tx.branchStockMovement.create({
        data: { branchStockId: batch.branchStockId, type: "EXPIRE", quantity: sellable, stockAfter: after.stock, batchId: batch.id, batchDelta: 0, reason: `Expired on ${fromDbDate(batch.expiryDate)}` },
      });
      await refreshOffer(tx, batch.branchStockId);
      return { vendorId: batch.branchStock.branch.vendorId, listingId: batch.branchStockId, batchNo: batch.batchNo, expiryDate: fromDbDate(batch.expiryDate), quantity: batch.qtyLeft };
    });
    if (done && done.quantity > 0) expired.push(done);
  }
  return expired;
}

/** Batches still on hand that expire within `days` (default: each shop's own alert window), soonest first. */
export async function expiringBatches(scope: { vendorId?: string; branchId?: string }, days?: number, today = todayIST()) {
  const vendors = scope.vendorId
    ? await prisma.vendor.findMany({ where: { id: scope.vendorId }, select: { id: true, expiryAlertDays: true } })
    : await prisma.vendor.findMany({ where: { status: "APPROVED" }, select: { id: true, expiryAlertDays: true } });
  const windowOf = new Map(vendors.map((vendor) => [vendor.id, days ?? vendor.expiryAlertDays]));
  const widest = Math.max(0, ...windowOf.values());
  const batches = await prisma.stockBatch.findMany({
    where: {
      status: { in: ["ACTIVE", "ON_HOLD"] },
      qtyLeft: { gt: 0 },
      expiryDate: { gte: toDbDate(today), lte: toDbDate(addDays(today, widest)) },
      branchStock: { branch: { vendorId: { in: [...windowOf.keys()] }, ...(scope.branchId ? { id: scope.branchId } : {}) } },
    },
    orderBy: [{ expiryDate: "asc" }, { receivedAt: "asc" }],
    include: {
      branchStock: {
        select: { id: true, branch: { select: { id: true, name: true, vendorId: true } }, variant: { select: { sku: true, label: true, product: { select: { name: true } } } } },
      },
    },
  });
  return batches.flatMap((batch) => {
    const daysLeft = daysUntil(fromDbDate(batch.expiryDate!), today);
    if (daysLeft > (windowOf.get(batch.branchStock.branch.vendorId) ?? 0)) return [];
    const { variant, branch } = batch.branchStock;
    return [
      {
        ...toBatchRow(batch, { includeCost: true }),
        daysLeft,
        vendorId: branch.vendorId,
        listingId: batch.branchStock.id,
        branch: { id: branch.id, name: branch.name },
        product: `${variant.product.name}${variant.label !== "Default" ? ` (${variant.label})` : ""}`,
        sku: variant.sku,
      },
    ];
  });
}

const STATUS_RANK = { ACTIVE: 0, ON_HOLD: 1, EXPIRED: 2, RECALLED: 3 } as const;

/** A listing's batches in the order they will sell: on-sale FEFO first, then held, then retired, then empty. */
export async function listBatches(scope: { vendorId?: string }, listingId: string, query: BatchListQuery, { includeCost }: { includeCost: boolean }) {
  if (scope.vendorId) await vendorListing(prisma, scope.vendorId, listingId);
  const batches = await prisma.stockBatch.findMany({
    where: { branchStockId: listingId, ...(query.include === "open" ? { qtyLeft: { gt: 0 } } : {}) },
  });
  const sorted = batches.sort(
    (a, b) => Number(a.qtyLeft === 0) - Number(b.qtyLeft === 0) || STATUS_RANK[a.status] - STATUS_RANK[b.status] || fefoOrder(toSellable(a), toSellable(b)),
  );
  return sorted.map((batch) => toBatchRow(batch, { includeCost }));
}

const listingSelect = {
  id: true,
  price: true,
  mrp: true,
  offerPrice: true,
  offerMrp: true,
  offerQty: true,
  costPrice: true,
  stock: true,
  lowStockThreshold: true,
  isAvailable: true,
  barcode: true,
  updatedAt: true,
  branch: { select: { id: true, name: true, vendor: { select: { id: true, slug: true, shopName: true } } } },
  variant: {
    select: {
      id: true,
      sku: true,
      label: true,
      unit: true,
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          createdByVendorId: true,
          category: { select: { name: true } },
          images: { take: 1, orderBy: { sortOrder: "asc" }, select: { url: true } },
        },
      },
    },
  },
} satisfies Prisma.BranchVariantStockSelect;

type ListingRow = Prisma.BranchVariantStockGetPayload<{ select: typeof listingSelect }>;

export function toListingRow(row: ListingRow, { includeCost }: { includeCost: boolean }) {
  return {
    id: row.id,
    price: row.price,
    mrp: row.mrp,
    /** What customers see while a batch with its own price is next to sell. */
    offer: row.offerPrice === null ? null : { price: row.offerPrice, mrp: row.offerMrp ?? row.mrp, quantity: row.offerQty },
    costPrice: includeCost ? row.costPrice : undefined,
    stock: row.stock,
    lowStockThreshold: row.lowStockThreshold,
    isAvailable: row.isAvailable,
    status: row.stock === 0 ? "out" : row.stock <= row.lowStockThreshold ? "low" : "in",
    updatedAt: row.updatedAt,
    branch: { id: row.branch.id, name: row.branch.name },
    vendor: row.branch.vendor,
    barcode: row.barcode,
    variant: { id: row.variant.id, sku: row.variant.sku, label: row.variant.label, unit: row.variant.unit },
    product: {
      id: row.variant.product.id,
      name: row.variant.product.name,
      slug: row.variant.product.slug,
      isActive: row.variant.product.isActive,
      category: row.variant.product.category.name,
      imageUrl: row.variant.product.images[0]?.url ?? null,
      ownedByVendor: row.variant.product.createdByVendorId !== null,
    },
  };
}

/** Listing table for a vendor (own stock, with cost) or the admin (read-only, any vendor). */
export async function listListings(scope: { vendorId?: string }, query: ListingStockQuery, { includeCost }: { includeCost: boolean }) {
  const and: Prisma.BranchVariantStockWhereInput[] = [];
  if (scope.vendorId) and.push({ branch: { vendorId: scope.vendorId } });
  if (query.vendorId) and.push({ branch: { vendorId: query.vendorId } });
  if (query.branchId) and.push({ branchId: query.branchId });
  if (query.q) {
    // The index adds Hindi, Hinglish and misspelt names; exact SKU, label and name still match without it.
    const indexed = await searchProductIds(query.q, { admin: true });
    and.push({
      OR: [
        { variant: { sku: { contains: query.q, mode: "insensitive" } } },
        { variant: { label: { contains: query.q, mode: "insensitive" } } },
        { variant: { product: { name: { contains: query.q, mode: "insensitive" } } } },
        ...(indexed?.length ? [{ variant: { productId: { in: indexed } } }] : []),
      ],
    });
  }
  // A parent category also matches its sub-categories.
  if (query.categoryId) and.push({ variant: { product: { OR: [{ categoryId: query.categoryId }, { category: { parentId: query.categoryId } }] } } });
  if (query.status === "low") and.push({ stock: { gt: 0, lte: prisma.branchVariantStock.fields.lowStockThreshold } });
  if (query.status === "out") and.push({ stock: 0 });
  if (query.status === "in") and.push({ stock: { gt: prisma.branchVariantStock.fields.lowStockThreshold } });

  const byName = { variant: { product: { name: "asc" } } } as const;
  const where: Prisma.BranchVariantStockWhereInput = { AND: and };
  const [rows, total] = await Promise.all([
    prisma.branchVariantStock.findMany({
      where,
      // Alphabetical by default; "lowest stock first" otherwise fills page one with empty rows.
      orderBy: query.sort === "stock" ? [{ stock: "asc" }, byName] : [byName, { variant: { sortOrder: "asc" } }],
      ...toSkipTake(query),
      select: listingSelect,
    }),
    prisma.branchVariantStock.count({ where }),
  ]);
  return { items: rows.map((row) => toListingRow(row, { includeCost })), meta: pageMeta(query, total) };
}

export async function listListingMovements(scope: { vendorId?: string }, listingId: string, query: PaginationQuery) {
  if (scope.vendorId) await vendorListing(prisma, scope.vendorId, listingId);
  const where = { branchStockId: listingId };
  const [items, total] = await Promise.all([
    prisma.branchStockMovement.findMany({ where, orderBy: { createdAt: "desc" }, ...toSkipTake(query) }),
    prisma.branchStockMovement.count({ where }),
  ]);
  return { items, meta: pageMeta(query, total) };
}

/**
 * Goods on hand valued at each batch's own cost, or the selling price where a batch has none.
 * Held batches count: the vendor has paid for them even though they are not on sale yet.
 */
export async function stockValueByListing(db: Db, listings: Prisma.BranchVariantStockWhereInput): Promise<Map<string, number>> {
  const batches = await db.stockBatch.findMany({
    where: { status: { in: ["ACTIVE", "ON_HOLD"] }, qtyLeft: { gt: 0 }, branchStock: listings },
    select: { branchStockId: true, qtyLeft: true, costPrice: true, branchStock: { select: { price: true, variant: { select: { unit: true } } } } },
  });
  const value = new Map<string, number>();
  for (const batch of batches) {
    const amount = amountFor(batch.costPrice ?? batch.branchStock.price, batch.qtyLeft, batch.branchStock.variant.unit);
    value.set(batch.branchStockId, (value.get(batch.branchStockId) ?? 0) + amount);
  }
  return value;
}

export async function stockSummary(scope: { vendorId?: string; branchId?: string }) {
  const base: Prisma.BranchVariantStockWhereInput = {
    isAvailable: true,
    ...(scope.vendorId ? { branch: { vendorId: scope.vendorId } } : {}),
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
  };
  const [low, out, units, loose, held, value] = await Promise.all([
    prisma.branchVariantStock.count({ where: { ...base, stock: { gt: 0, lte: prisma.branchVariantStock.fields.lowStockThreshold } } }),
    prisma.branchVariantStock.count({ where: { ...base, stock: 0 } }),
    prisma.branchVariantStock.aggregate({ where: { ...base, variant: { unit: "PIECE" } }, _sum: { stock: true } }),
    prisma.branchVariantStock.aggregate({ where: { ...base, variant: { unit: "WEIGHT" } }, _sum: { stock: true } }),
    prisma.stockBatch.aggregate({ where: { status: "ON_HOLD", branchStock: base }, _sum: { qtyLeft: true } }),
    stockValueByListing(prisma, base),
  ]);
  return {
    lowStock: low,
    outOfStock: out,
    /** Packs on sale. */
    totalUnits: units._sum.stock ?? 0,
    /** Loose goods on sale, in grams. */
    looseGrams: loose._sum.stock ?? 0,
    /** Received but held off sale. */
    heldUnits: held._sum.qtyLeft ?? 0,
    /** On sale and held, at each batch's cost. */
    stockValue: [...value.values()].reduce((sum, amount) => sum + amount, 0),
  };
}

/**
 * Keeps the catalog's denormalised price fields (used for sorting and price filters) in step
 * with the cheapest listing of an approved, active shop.
 */
export async function syncProductPricing(db: Db, productId: string) {
  const listings = await db.branchVariantStock.findMany({
    where: { isAvailable: true, variant: { productId, isActive: true, unit: "PIECE" }, branch: { isActive: true, vendor: { status: "APPROVED" } } },
    select: { price: true, mrp: true, offerPrice: true, offerMrp: true },
  });
  if (listings.length === 0) return;
  // Customers see a batch offer first, so "from ₹X" and price sorting use it too.
  const shown = listings.map((row) => ({ price: row.offerPrice ?? row.price, mrp: row.offerMrp ?? row.mrp }));
  const cheapest = shown.reduce((best, row) => (row.price < best.price ? row : best));
  const discountPercent = cheapest.mrp > cheapest.price ? Math.round(((cheapest.mrp - cheapest.price) / cheapest.mrp) * 100) : 0;
  await db.product.update({ where: { id: productId }, data: { minPrice: cheapest.price, minMrp: cheapest.mrp, discountPercent } });
}

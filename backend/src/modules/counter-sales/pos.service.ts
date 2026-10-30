import { AppError } from "../../shared/errors/app-error.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { inBackground } from "../../integrations/notify/index.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { applyListingStockChange, lockListings, sellableTiers } from "../branch-stock/branch-stock.service.js";
import type { StockChangeResult } from "../branch-stock/branch-stock.types.js";
import { batchCostTotal, unitCost } from "../branch-stock/fefo.js";
import { nextBillNumber } from "../documents/numbering.js";
import { notifyLowStock } from "../orders/order-events.js";
import { priceCounterBill, priceTiers, settlePayments, withoutFirst, type CounterExtra, type CounterLine } from "../pricing/pricing.js";
import type { PriceTier } from "../pricing/pricing.types.js";
import type { CounterQuoteInput, CounterSaleInput } from "./counter-sales.schema.js";

/**
 * The counter (POS): prices a bag with the same FEFO batches and pricing.ts rules as online
 * checkout, and saves it as a bill. Stock leaves through branch-stock.service.ts.
 */

type LineMeta = { listingId: string; unit: CounterLine["unit"]; productName: string; variantLabel: string; hsnCode: string | null; gstRateBps: number; override: boolean };
type ExtraMeta = { extraId: string; name: string; hsnCode: string | null; gstRateBps: number; price: number };

async function loadBill(db: Db, vendorId: string, input: CounterQuoteInput) {
  const branch = await db.branch.findFirst({ where: { id: input.branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { id: true, slug: true, billPrefix: true, gstScheme: true } });
  const listingIds = [...new Set(input.items.map((item) => item.listingId))];
  const listings = await db.branchVariantStock.findMany({
    where: { id: { in: listingIds }, branchId: input.branchId },
    select: { id: true, price: true, mrp: true, variant: { select: { label: true, unit: true, product: { select: { name: true, gstRateBps: true, hsnCode: true } } } } },
  });
  if (listings.length !== listingIds.length) throw AppError.badRequest("An item on this bill is not sold at this shop");
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const stock = await sellableTiers(db, listings);

  const lines: CounterLine[] = [];
  const meta = new Map<string, LineMeta>();
  input.items.forEach((item, index) => {
    const listing = byId.get(item.listingId)!;
    const left = stock.get(listing.id) ?? [];
    const key = `l${index}`;
    lines.push({ key, unit: listing.variant.unit, quantity: item.quantity, stock: left, gstRateBps: listing.variant.product.gstRateBps, priceOverride: item.price, discount: item.discount });
    // A second line for the same item sees only what the first one left.
    stock.set(listing.id, withoutFirst(left, item.quantity));
    meta.set(key, {
      listingId: listing.id,
      unit: listing.variant.unit,
      productName: listing.variant.product.name,
      variantLabel: listing.variant.label,
      hsnCode: listing.variant.product.hsnCode,
      gstRateBps: listing.variant.product.gstRateBps,
      override: item.price !== undefined,
    });
  });

  const extraIds = [...new Set(input.extras.map((extra) => extra.extraId))];
  const extraRows = await db.vendorExtra.findMany({ where: { id: { in: extraIds }, vendorId, isActive: true } });
  if (extraRows.length !== extraIds.length) throw AppError.badRequest("An extra on this bill is not available");
  const extraById = new Map(extraRows.map((row) => [row.id, row]));
  const extras: CounterExtra[] = [];
  const extraMeta = new Map<string, ExtraMeta>();
  input.extras.forEach((entry, index) => {
    const row = extraById.get(entry.extraId)!;
    const key = `e${index}`;
    extras.push({ key, price: row.price, quantity: entry.quantity, gstRateBps: row.gstRateBps });
    extraMeta.set(key, { extraId: row.id, name: row.name, hsnCode: row.hsnCode, gstRateBps: row.gstRateBps, price: row.price });
  });

  const bill = priceCounterBill({ lines, extras, billDiscount: input.billDiscount, showGst: vendor.gstScheme === "REGULAR" });
  return { vendor, lines, extras, meta, extraMeta, bill };
}

/** Live bill for the bag on screen. */
export async function quoteCounterBill(vendorId: string, input: CounterQuoteInput) {
  const { vendor, lines, meta, extraMeta, bill } = await loadBill(prisma, vendorId, input);
  return {
    gstScheme: vendor.gstScheme,
    ...bill,
    lines: bill.lines.map((line, index) => ({ ...line, ...meta.get(line.key)!, quantity: lines[index]!.quantity })),
    extras: bill.extras.map((extra) => ({ ...extra, ...extraMeta.get(extra.key)! })),
  };
}

const sameTiers = (a: PriceTier[], b: PriceTier[]) => a.length === b.length && a.every((tier, index) => tier.quantity === b[index]!.quantity && tier.price === b[index]!.price && tier.mrp === b[index]!.mrp);

async function existingBill(vendorId: string, clientId: string | undefined) {
  if (!clientId) return null;
  const sale = await prisma.counterSale.findUnique({ where: { vendorId_clientId: { vendorId, clientId } }, select: { id: true } });
  return sale ? getCounterSale(vendorId, sale.id) : null;
}

/** Saves a counter bill. A repeated `clientId` returns the first bill instead of billing twice. */
export async function createCounterBill(vendorId: string, input: CounterSaleInput, actor: AuditActor) {
  const previous = await existingBill(vendorId, input.clientId);
  if (previous) return previous;
  const lowStock: StockChangeResult[] = [];

  let saleId: string;
  try {
    saleId = await prisma.$transaction(async (tx) => {
      // Lock first, so the batches priced are the ones the bill takes.
      await lockListings(tx, input.items.map((item) => item.listingId));
      const { vendor, lines, extras, meta, extraMeta, bill } = await loadBill(tx, vendorId, input);
      const failed = bill.lines.find((line) => line.error);
      if (failed) throw new AppError(failed.error === "Price cannot be above MRP" ? "BAD_REQUEST" : "OUT_OF_STOCK", `${meta.get(failed.key)!.productName}: ${failed.error}`, { line: Number(failed.key.slice(1)) });
      if (input.expectedTotal !== undefined && input.expectedTotal !== bill.total) {
        throw new AppError("PRICE_CHANGED", "The bill total changed. Check it and take payment again.", { total: bill.total });
      }
      const payments = input.payments ?? (bill.total > 0 ? [{ mode: input.method, amount: bill.total }] : []);
      const settled = settlePayments(bill.total, payments, input.cashTendered);
      if ("error" in settled) throw AppError.badRequest(settled.error);

      const number = await nextBillNumber(tx, vendor, input.series);
      const created = await tx.counterSale.create({
        data: {
          number,
          vendorId,
          branchId: input.branchId,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          total: bill.total,
          method: settled.primary === "COINS" ? "OTHER" : settled.primary,
          clientId: input.clientId,
          series: input.series,
          gstScheme: vendor.gstScheme,
          itemsGross: bill.itemsGross,
          lineDiscount: bill.lineDiscount,
          billDiscount: bill.billDiscount,
          extrasTotal: bill.extrasTotal,
          itemsMrp: bill.itemsMrp,
          taxable: bill.taxable,
          cgst: bill.cgst,
          sgst: bill.sgst,
          roundOff: bill.roundOff,
          cashTendered: input.cashTendered,
          changeDue: settled.changeDue,
          createdById: actor.id,
          payments: { create: payments.map((part) => ({ mode: part.mode, amount: part.amount, reference: "reference" in part ? part.reference : undefined })) },
        },
      });

      for (const [index, line] of bill.lines.entries()) {
        const info = meta.get(line.key)!;
        const change = await applyListingStockChange(tx, {
          listingId: info.listingId,
          delta: -lines[index]!.quantity,
          type: "COUNTER_SALE",
          reason: `Counter bill ${number}`,
          counterSaleId: created.id,
          actorId: actor.id,
        });
        if (change?.crossedLow) lowStock.push(change);
        const splits = change?.batches ?? [];
        // Cannot happen under the lock; refuse rather than bill prices nobody saw.
        if (!info.override && !sameTiers(priceTiers(splits.map((split) => ({ quantity: split.quantity, price: split.unitPrice, mrp: split.unitMrp }))), line.parts)) {
          throw new AppError("PRICE_CHANGED", "Stock changed while billing. Check the bill again.", { total: bill.total });
        }
        const costTotal = batchCostTotal(splits, info.unit);
        await tx.counterSaleItem.create({
          data: {
            saleId: created.id,
            kind: "ITEM",
            listingId: info.listingId,
            unit: info.unit,
            productName: info.productName,
            variantLabel: info.variantLabel,
            hsnCode: info.hsnCode,
            gstRateBps: info.gstRateBps,
            price: line.parts[0]!.price,
            mrp: line.parts[0]!.mrp,
            tiers: line.parts,
            discount: line.lineDiscount + line.billDiscount,
            taxable: line.taxable,
            tax: line.cgst + line.sgst,
            costTotal,
            costPrice: unitCost(costTotal, lines[index]!.quantity, info.unit),
            quantity: lines[index]!.quantity,
            lineTotal: line.total,
          },
        });
      }
      for (const [index, extra] of bill.extras.entries()) {
        const info = extraMeta.get(extra.key)!;
        await tx.counterSaleItem.create({
          data: {
            saleId: created.id,
            kind: "EXTRA",
            extraId: info.extraId,
            productName: info.name,
            variantLabel: "",
            hsnCode: info.hsnCode,
            gstRateBps: info.gstRateBps,
            price: info.price,
            quantity: extras[index]!.quantity,
            lineTotal: extra.total,
            taxable: extra.taxable,
            tax: extra.cgst + extra.sgst,
            costTotal: 0,
          },
        });
      }
      await audit(tx, actor, {
        action: "counter_sale.create",
        entity: "counter_sale",
        entityId: created.id,
        vendorId,
        data: { number, total: bill.total, lineDiscount: bill.lineDiscount, billDiscount: bill.billDiscount, payments },
      });
      return created.id;
    });
  } catch (error) {
    // Two devices sent the same bill at once: the other one won the unique (vendorId, clientId).
    const raced = await existingBill(vendorId, input.clientId);
    if (raced) return raced;
    throw error;
  }

  inBackground(() => notifyLowStock(vendorId, lowStock));
  return getCounterSale(vendorId, saleId);
}

export async function getCounterSale(vendorId: string, id: string) {
  const sale = await prisma.counterSale.findFirst({
    where: { id, vendorId },
    include: {
      items: { orderBy: [{ kind: "asc" }, { id: "asc" }] },
      payments: true,
      vendor: { select: { shopName: true, address: true, phone: true, gstin: true, gstScheme: true } },
    },
  });
  if (!sale) throw AppError.notFound("Bill");
  const branch = await prisma.branch.findUnique({ where: { id: sale.branchId }, select: { name: true, address: true, city: true, pincode: true } });
  return { ...sale, branch };
}

/** Everything the POS needs to scan and search offline: every listing of the branch. */
export async function posCatalog(vendorId: string, branchId: string) {
  const branch = await prisma.branch.findFirst({ where: { id: branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
  const rows = await prisma.branchVariantStock.findMany({
    where: { branchId, variant: { isActive: true, product: { isActive: true } } },
    orderBy: { variant: { product: { name: "asc" } } },
    select: {
      id: true,
      price: true,
      mrp: true,
      offerPrice: true,
      offerMrp: true,
      offerQty: true,
      costPrice: true,
      stock: true,
      barcode: true,
      variant: {
        select: {
          sku: true,
          barcode: true,
          label: true,
          unit: true,
          product: { select: { name: true, gstRateBps: true, hsnCode: true, tracksExpiry: true, images: { take: 1, orderBy: { sortOrder: "asc" }, select: { url: true } } } },
        },
      },
    },
  });
  return rows.map((row) => ({
    listingId: row.id,
    productName: row.variant.product.name,
    variantLabel: row.variant.label,
    sku: row.variant.sku,
    /** Codes that find this item when scanned: the shop's own first, then the printed one. */
    codes: [row.barcode, row.variant.barcode, row.variant.sku].filter((code): code is string => !!code),
    unit: row.variant.unit,
    price: row.offerPrice ?? row.price,
    mrp: row.offerMrp ?? row.mrp,
    stock: row.stock,
    gstRateBps: row.variant.product.gstRateBps,
    hsnCode: row.variant.product.hsnCode,
    /** Perishable: stock in needs an expiry date. */
    tracksExpiry: row.variant.product.tracksExpiry,
    costPrice: row.costPrice,
    imageUrl: row.variant.product.images[0]?.url ?? null,
  }));
}

/** One scanned code: the shop's own barcode, the printed one, or a SKU. */
export async function posLookup(vendorId: string, branchId: string, code: string) {
  const catalog = await posCatalog(vendorId, branchId);
  const wanted = code.toLowerCase();
  const hit = catalog.find((row) => row.codes.some((value) => value.toLowerCase() === wanted));
  if (!hit) throw AppError.notFound("Item for this code");
  return hit;
}

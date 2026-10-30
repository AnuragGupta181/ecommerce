import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { nextBillNumber } from "../documents/numbering.js";
import { pageMeta, paginationQuery, toSkipTake } from "../../shared/utils/pagination.js";
import { prisma } from "../../infra/db/prisma.js";
import { inBackground } from "../../integrations/notify/index.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { applyListingStockChange } from "../branch-stock/branch-stock.service.js";
import type { StockChangeResult } from "../branch-stock/branch-stock.types.js";
import { batchCostTotal, unitCost } from "../branch-stock/fefo.js";
import { amountFor } from "../pricing/pricing.js";
import { notifyLowStock } from "../orders/order-events.js";
import { optionalDayRange } from "../../shared/utils/day-range.js";

export const counterSaleSchema = z.object({
  branchId: z.string().min(1),
  items: z
    .array(
      z.object({
        listingId: z.string().min(1),
        /** Pieces, or grams for loose goods. */
        quantity: z.number().int().min(1).max(1_000_000),
        /** Override for a negotiated price at the counter; defaults to the listing price. */
        price: z.number().int().min(0).optional(),
      }),
    )
    .min(1)
    .max(100),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: z.string().trim().max(20).optional(),
  method: z.enum(["CASH", "UPI", "OTHER"]).default("CASH"),
});

export const counterSaleListQuery = paginationQuery.extend({
  branchId: z.string().optional(),
  ...optionalDayRange,
});

export type CounterSaleInput = z.infer<typeof counterSaleSchema>;
export type CounterSaleListQuery = z.infer<typeof counterSaleListQuery>;

/** An in-shop bill. Stock leaves the same way an online order takes it. */
export async function createCounterSale(vendorId: string, input: CounterSaleInput, actor: AuditActor) {
  const branch = await prisma.branch.findFirst({ where: { id: input.branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
  const lowStock: StockChangeResult[] = [];

  const sale = await prisma.$transaction(async (tx) => {
    const listings = await tx.branchVariantStock.findMany({
      where: { id: { in: input.items.map((item) => item.listingId) }, branchId: input.branchId },
      select: { id: true, price: true, variant: { select: { label: true, unit: true, product: { select: { name: true } } } } },
    });
    const byId = new Map(listings.map((listing) => [listing.id, listing]));
    const lines = input.items.map((item) => {
      const listing = byId.get(item.listingId);
      if (!listing) throw AppError.badRequest("An item on this bill is not sold at this shop");
      const price = item.price ?? listing.price;
      return {
        listingId: listing.id,
        unit: listing.variant.unit,
        productName: listing.variant.product.name,
        variantLabel: listing.variant.label,
        price,
        quantity: item.quantity,
        // Loose goods: quantity is grams and price is per kg.
        lineTotal: amountFor(price, item.quantity, listing.variant.unit),
      };
    });

    // Stock leaves first so each line's cost comes from the batches it was taken from.
    const vendor = await tx.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { id: true, slug: true, billPrefix: true } });
    const number = await nextBillNumber(tx, vendor);
    const items = [];
    for (const line of lines) {
      const change = await applyListingStockChange(tx, {
        listingId: line.listingId,
        delta: -line.quantity,
        type: "COUNTER_SALE",
        reason: `Counter bill ${number}`,
        actorId: actor.id,
      });
      if (change?.crossedLow) lowStock.push(change);
      const { unit, ...item } = line;
      const costTotal = batchCostTotal(change?.batches ?? [], unit);
      items.push({ ...item, costPrice: unitCost(costTotal, line.quantity, unit), costTotal });
    }

    const created = await tx.counterSale.create({
      data: {
        number,
        vendorId,
        branchId: input.branchId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        total: lines.reduce((sum, line) => sum + line.lineTotal, 0),
        method: input.method,
        createdById: actor.id,
        items: { create: items },
      },
      include: { items: true },
    });
    await audit(tx, actor, { action: "counter_sale.create", entity: "counter_sale", entityId: created.id, vendorId, data: { total: created.total } });
    return created;
  });

  inBackground(() => notifyLowStock(vendorId, lowStock));
  return sale;
}

export async function listCounterSales(vendorId: string, query: CounterSaleListQuery) {
  const where: Prisma.CounterSaleWhereInput = {
    vendorId,
    branchId: query.branchId,
    createdAt: query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
  };
  const [items, total, sum] = await Promise.all([
    prisma.counterSale.findMany({ where, orderBy: { createdAt: "desc" }, ...toSkipTake(query), include: { _count: { select: { items: true } } } }),
    prisma.counterSale.count({ where }),
    prisma.counterSale.aggregate({ where, _sum: { total: true } }),
  ]);
  return { items: items.map(({ _count, ...sale }) => ({ ...sale, itemCount: _count.items })), meta: { ...pageMeta(query, total), totalAmount: sum._sum.total ?? 0 } };
}

export async function getCounterSale(vendorId: string, id: string) {
  const sale = await prisma.counterSale.findFirst({ where: { id, vendorId }, include: { items: true, vendor: { select: { shopName: true, address: true, phone: true, gstin: true } } } });
  if (!sale) throw AppError.notFound("Bill");
  return sale;
}

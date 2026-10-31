import { z } from "zod";
import { batchReceiveSchema } from "../branch-stock/branch-stock.schema.js";
import { barcodeSchema } from "../products/products.schema.js";
import { dayRange } from "../../shared/utils/day-range.js";

const paise = z.number().int().min(0).max(100_000_000);
/** The owner's PIN when a staff member does an owner-only step. */
const ownerPin = z.string().regex(/^\d{4,6}$/, "PIN is 4 to 6 digits").optional();
const discountSchema = z.object({ type: z.enum(["FLAT", "PERCENT"]), value: z.number().int().min(0).max(100_000_000) }).refine((d) => d.type === "FLAT" || d.value <= 10_000, {
  message: "A percent discount is at most 100%",
  path: ["value"],
});

const billLines = {
  branchId: z.string().min(1),
  items: z
    .array(
      z.object({
        listingId: z.string().min(1),
        /** Pieces, or grams for loose goods. */
        quantity: z.number().int().min(1).max(1_000_000),
        /** Cashier's price per piece (or per kg); never above MRP. */
        price: paise.optional(),
        discount: discountSchema.optional(),
      }),
    )
    .max(200)
    .default([]),
  extras: z.array(z.object({ extraId: z.string().min(1), quantity: z.number().int().min(1).max(100).default(1) })).max(20).default([]),
  billDiscount: discountSchema.optional(),
};

/** Live total while the bag fills; nothing is saved. */
export const counterQuoteSchema = z.object(billLines);

/** A counter bill. Without `payments`, `method` takes the whole total (older portal form). */
export const counterSaleSchema = z
  .object({
    ...billLines,
    payments: z.array(z.object({ mode: z.enum(["CASH", "UPI", "COINS", "OTHER", "MEMBERSHIP"]), amount: paise.min(1), reference: z.string().trim().max(60).optional() })).max(4).optional(),
    method: z.enum(["CASH", "UPI", "OTHER"]).default("CASH"),
    cashTendered: paise.optional(),
    customerName: z.string().trim().max(80).optional(),
    customerPhone: z.string().trim().max(20).optional(),
    /** Unique per bill from the billing device: a retry or an offline re-sync is stored once. */
    clientId: z.string().trim().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
    /** Billing device series (e.g. "C1"), its own bill number sequence. */
    series: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/).optional(),
    /** The total the cashier showed; a different server total fails with PRICE_CHANGED. */
    expectedTotal: paise.optional(),
    /** Billed with no internet and synced later: carries its own device-series `number` and `soldAt`. */
    offline: z.boolean().default(false),
    ownerPin,
    number: z.string().trim().max(40).optional(),
    soldAt: z.coerce.date().optional(),
  })
  .refine((bill) => bill.items.length + bill.extras.length > 0, { message: "Add at least one item", path: ["items"] })
  .refine((bill) => !bill.offline || (!!bill.clientId && !!bill.series && !!bill.number && !!bill.soldAt), {
    message: "An offline bill needs its clientId, series, number and soldAt",
    path: ["number"],
  })
  .refine((bill) => !bill.offline || !bill.payments?.some((part) => part.mode === "COINS" || part.mode === "MEMBERSHIP"), { message: "Coins and memberships need the internet", path: ["payments"] })
  .refine((bill) => !bill.offline || bill.items.every((item) => item.price !== undefined), {
    message: "An offline bill sends the price it charged on every line",
    path: ["items"],
  });

export const posSeriesQuery = z.object({ series: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/) });
export const resolveMismatchSchema = z.object({ note: z.string().trim().max(200).optional() });

export const posCatalogQuery = z.object({ branchId: z.string().min(1) });
export const posCustomerQuery = z.object({ phone: z.string().trim().min(10).max(20), total: z.coerce.number().int().min(0).default(0) });
export const posLookupQuery = z.object({ branchId: z.string().min(1), code: z.string().trim().min(1).max(64) });

export type CounterQuoteInput = z.infer<typeof counterQuoteSchema>;
export type CounterSaleInput = z.infer<typeof counterSaleSchema>;

/** A supplier delivery at the counter: every line becomes a batch, all in one transaction. */
export const stockInSchema = z.object({
  branchId: z.string().min(1),
  supplier: z.string().trim().min(1).max(120).optional(),
  invoiceNo: z.string().trim().min(1).max(60).optional(),
  note: z.string().trim().min(1).max(200).optional(),
  lines: z.array(batchReceiveSchema.and(z.object({ listingId: z.string().min(1) }))).min(1).max(200),
});

export const stockOutReasons = ["DAMAGED", "EXPIRED", "OWN_USE", "SUPPLIER_RETURN", "OTHER"] as const;

/** Units leaving for good. A line names a batch, or takes first expiry first from what is on sale. */
export const stockOutSchema = z.object({
  branchId: z.string().min(1),
  reason: z.enum(stockOutReasons),
  note: z.string().trim().max(200).optional(),
  ownerPin,
  lines: z
    .array(z.object({ listingId: z.string().min(1), quantity: z.number().int().min(1).max(1_000_000), batchId: z.string().min(1).optional() }))
    .min(1)
    .max(200),
});

/** Teaches the counter an unknown scan: the code becomes the listing's shop barcode. */
export const linkBarcodeSchema = z.object({ branchId: z.string().min(1), listingId: z.string().min(1), code: barcodeSchema });

export type StockInInput = z.infer<typeof stockInSchema>;
export type StockOutInput = z.infer<typeof stockOutSchema>;
export type LinkBarcodeInput = z.infer<typeof linkBarcodeSchema>;

export const shiftOpenSchema = z.object({
  branchId: z.string().min(1),
  series: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/).optional(),
  openingCash: paise,
});
export const shiftCloseSchema = z.object({ countedCash: paise, note: z.string().trim().max(300).optional() });
export const shiftQuery = z.object({ branchId: z.string().min(1), series: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/).optional() });

/** Goods back on a counter bill: which lines, how many (pieces or grams), and how the money goes back. */
export const counterReturnSchema = z.object({
  saleId: z.string().min(1),
  reason: z.string().trim().min(3).max(300),
  refundMode: z.enum(["CASH", "UPI", "COINS", "EXCHANGE"]),
  ownerPin,
  lines: z.array(z.object({ saleItemId: z.string().min(1), quantity: z.number().int().min(1).max(1_000_000) })).min(1).max(200),
});

export const posSummaryQuery = z.object({ ...dayRange, branchId: z.string().optional(), vendorId: z.string().optional() });

export type ShiftOpenInput = z.infer<typeof shiftOpenSchema>;
export type ShiftCloseInput = z.infer<typeof shiftCloseSchema>;
export type CounterReturnInput = z.infer<typeof counterReturnSchema>;
export type PosSummaryQuery = z.infer<typeof posSummaryQuery>;

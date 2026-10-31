import { z } from "zod";
import { paginationQuery } from "../../shared/utils/pagination.js";
import { isIsoDate } from "../pricing/subscription.js";

const isoDate = z.string().refine(isIsoDate, "Use a YYYY-MM-DD date");
const paise = z.number().int().min(0);
const optionalText = (max: number) => z.string().trim().min(1).max(max).optional();

export const stockAdjustSchema = z.object({
  mode: z.enum(["IN", "OUT", "SET"]),
  quantity: z.number().int().min(0).max(1_000_000),
  reason: z.string().trim().min(2, "Add a reason for the stock log").max(200),
  /** Staff removing or lowering stock need the owner's PIN. */
  ownerPin: z.string().regex(/^\d{4,6}$/).optional(),
});

export const listingStockQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["all", "in", "low", "out"]).default("all"),
  branchId: z.string().optional(),
  categoryId: z.string().optional(),
  sort: z.enum(["name", "stock"]).default("name"),
  /** Admin only: which vendor's stock to view. */
  vendorId: z.string().optional(),
});

/** A new delivery of goods for a listing. */
export const batchReceiveSchema = z
  .object({
    quantity: z.number().int().min(1).max(1_000_000),
    batchNo: optionalText(60),
    mfgDate: isoDate.optional(),
    expiryDate: isoDate.optional(),
    /** Per unit; falls back to the listing's cost. */
    costPrice: paise.optional(),
    /** MRP printed on this batch. */
    mrp: paise.min(1).optional(),
    /** Offer price for this batch only, e.g. to clear stock near expiry. */
    salePrice: paise.min(1).optional(),
    supplier: optionalText(120),
    invoiceNo: optionalText(60),
    note: optionalText(200),
    /** Count it in inventory but keep it off sale until released. */
    hold: z.boolean().default(false),
  })
  .refine((value) => !value.mfgDate || !value.expiryDate || value.mfgDate <= value.expiryDate, {
    message: "Expiry date cannot be before the manufacturing date",
    path: ["expiryDate"],
  })
  .refine((value) => value.salePrice === undefined || value.mrp === undefined || value.salePrice <= value.mrp, {
    message: "Offer price cannot exceed the batch MRP",
    path: ["salePrice"],
  });

/** null clears the offer or the batch MRP; omitted keeps it. */
export const batchPriceSchema = z
  .object({ salePrice: paise.min(1).nullable().optional(), mrp: paise.min(1).nullable().optional() })
  .refine((value) => value.salePrice !== undefined || value.mrp !== undefined, { message: "Send salePrice or mrp" });

export const batchListQuery = z.object({
  /** "open" hides batches with nothing left. */
  include: z.enum(["open", "all"]).default("open"),
});

export const batchParams = z.object({ id: z.string().min(1), batchId: z.string().min(1) });

/** Omit quantity to write off everything left in the batch. */
export const batchWriteOffSchema = z.object({
  quantity: z.number().int().min(1).max(1_000_000).optional(),
  reason: z.string().trim().min(2, "Say why the stock is written off").max(200),
  ownerPin: z.string().regex(/^\d{4,6}$/).optional(),
});

export const batchRecallSchema = z.object({ reason: z.string().trim().min(5, "Say why the batch is recalled").max(500) });

export const expiringQuery = z.object({
  /** Defaults to the shop's own alert window. */
  days: z.coerce.number().int().min(0).max(365).optional(),
  branchId: z.string().optional(),
});

export type BatchWriteOffInput = z.infer<typeof batchWriteOffSchema>;
export type BatchRecallInput = z.infer<typeof batchRecallSchema>;
export type BatchReceiveInput = z.infer<typeof batchReceiveSchema>;
export type BatchListQuery = z.infer<typeof batchListQuery>;
export type BatchPriceInput = z.infer<typeof batchPriceSchema>;
export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;
export type ListingStockQuery = z.infer<typeof listingStockQuery>;

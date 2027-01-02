import { z } from "zod";
import { paginationQuery } from "../../shared/utils/pagination.js";

export const returnPolicyValue = z.enum(["NONE", "REPLACE", "REFUND"]);
/** Hours after delivery in which a customer may ask; at most 30 days. */
export const returnHoursValue = z.number().int().min(1).max(720);

const lines = z
  .array(z.object({ orderItemId: z.string().min(1), quantity: z.number().int().min(1).max(1000) }))
  .min(1, "Choose at least one item")
  .max(50)
  .refine((rows) => new Set(rows.map((row) => row.orderItemId)).size === rows.length, "An item is listed twice");

const requestBase = z.object({
  items: lines,
  reason: z.enum(["CHANGED_MIND", "DAMAGED", "EXPIRED", "WRONG_ITEM"]),
  wish: z.enum(["REPLACEMENT", "REFUND"]),
  note: z.string().trim().max(500).optional(),
});

/** Only photos this API stored itself (`POST /uploads/return-photo`), never a link to another site's page. */
const photoUrl = z.url({ protocol: /^https?$/ }).max(1000).refine((url) => new URL(url).pathname.includes("/returns/"), "Upload the photo first");

export const returnRequestSchema = requestBase
  .extend({ photoUrl: photoUrl.optional() })
  .refine((input) => !["DAMAGED", "WRONG_ITEM"].includes(input.reason) || !!input.photoUrl, { message: "Add a photo of the item", path: ["photoUrl"] });

/** A customer who came without asking first; staff see the goods, so no photo. */
export const counterRequestSchema = requestBase.extend({ orderId: z.string().min(1) });

export const acceptReturnSchema = z.object({
  outcome: z.enum(["REPLACE", "REFUND"]),
  refundMode: z.enum(["CASH", "ONLINE"]).optional(),
  reference: z.string().trim().min(4, "Enter the UPI reference").max(60).optional(),
  /** Fewer units than asked for, when the customer brought fewer. */
  items: lines.optional(),
  ownerPin: z.string().regex(/^\d{4,6}$/, "PIN is 4 to 6 digits").optional(),
});

export const refundQuoteSchema = z.object({ items: lines });
export const rejectReturnSchema = z.object({ reason: z.string().trim().min(5, "Tell the customer why").max(300) });
export const returnLookupQuery = z.object({ q: z.string().trim().min(4, "Enter a return code, order number or phone").max(40) });
export const returnListQuery = paginationQuery.extend({
  status: z.enum(["OPEN", "REPLACED", "REFUNDED", "REJECTED", "LAPSED", "CANCELLED"]).optional(),
  vendorId: z.string().optional(),
});
export const shopPolicySchema = z.object({ policy: returnPolicyValue, hours: returnHoursValue.nullish() });

export type ReturnRequestInput = z.infer<typeof returnRequestSchema>;
export type CounterRequestInput = z.infer<typeof counterRequestSchema>;
export type AcceptReturnInput = z.infer<typeof acceptReturnSchema>;
export type ReturnListQuery = z.infer<typeof returnListQuery>;
export type ReturnLines = z.infer<typeof lines>;

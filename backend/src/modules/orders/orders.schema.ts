import { z } from "zod";
import { paginationQuery } from "../../shared/utils/pagination.js";
import { couponCodeSchema } from "../coupons/coupons.schema.js";
import { MAX_QTY_PER_LINE } from "../cart/quote.js";
import { optionalDayRange } from "../../shared/utils/day-range.js";

const orderStatus = z.enum([
  "AWAITING_PAYMENT",
  "PLACED",
  "CONFIRMED",
  "PACKED",
  "RIDER_ASSIGNED",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
  "RETURN_REJECTED",
]);

const checkoutBase = {
  couponCode: couponCodeSchema.optional(),
  useCoins: z.boolean().default(false),
  /** Pay what the shop membership allows (bonus at most 10%, then deposit); the rest by `paymentMethod`. */
  useMembership: z.boolean().default(false),
  /** "Buy now" bypasses the cart with explicit lines. */
  items: z
    .array(z.object({ variantId: z.string().min(1), quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE) }))
    .min(1)
    .max(20)
    .optional(),
  /** Shop for "buy now" lines; the cart's own shop is used otherwise. */
  branchId: z.string().min(1).optional(),
  /** PICKUP: the customer collects at the shop; no delivery fee or distance limit. */
  fulfilment: z.enum(["DELIVERY", "PICKUP"]).default("DELIVERY"),
};

export const quoteSchema = z.object({ ...checkoutBase, addressId: z.string().min(1).optional() });

const PICKUP_METHODS = ["PAY_AT_SHOP", "UPI_TO_SHOP", "ONLINE"];
const DELIVERY_METHODS = ["COD", "UPI_ON_DELIVERY", "UPI_TO_SHOP", "ONLINE"];

export const placeOrderSchema = z
  .object({
  ...checkoutBase,
  /** Required for delivery; a pickup only needs the customer's own contact. */
  addressId: z.string().min(1).optional(),
  paymentMethod: z.enum(["COD", "UPI_ON_DELIVERY", "PAY_AT_SHOP", "UPI_TO_SHOP", "ONLINE"]),
  note: z.string().trim().max(300).optional(),
  /** The quote's `payable` the customer agreed to; a different server total fails with PRICE_CHANGED. Optional for older app builds. */
  expectedPayable: z.number().int().min(0).optional(),
  })
  .refine((order) => order.fulfilment === "PICKUP" || !!order.addressId, { message: "Select a delivery address", path: ["addressId"] })
  .refine((order) => (order.fulfilment === "PICKUP" ? PICKUP_METHODS : DELIVERY_METHODS).includes(order.paymentMethod), {
    message: "Pickup orders pay online, at the shop or by UPI to the shop; deliveries pay online, on delivery or by UPI to the shop first",
    path: ["paymentMethod"],
  });

/** `Idempotency-Key` header: one value per checkout attempt, reused on retry. Optional for older app builds. */
export const idempotencyKeyHeader = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,100}$/, "Idempotency-Key must be 8-100 letters, digits, '-' or '_'")
  .optional();

export const cancelOrderSchema = z.object({ reason: z.string().trim().min(3).max(300) });
export const returnRequestSchema = z.object({ reason: z.string().trim().min(5).max(500) });

export const customerOrderListQuery = paginationQuery.extend({
  status: z.enum(["active", "delivered", "cancelled", "returns"]).optional(),
});

export const adminOrderListQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  status: orderStatus.optional(),
  riderId: z.string().optional(),
  vendorId: z.string().optional(),
  branchId: z.string().optional(),
  ...optionalDayRange,
});

export const updateStatusSchema = z.object({
  status: orderStatus,
  note: z.string().trim().max(300).optional(),
  /** Cancel only: the customer would not take the order, which counts against their pay-later. */
  refused: z.boolean().default(false),
});

export const assignRiderSchema = z.object({
  riderId: z.string().min(1),
  note: z.string().trim().max(300).optional(),
});

export const adminNoteSchema = z.object({ adminNote: z.string().trim().max(1000) });

/** Goods that came back damaged are not put on sale again unless the admin says so. */
export const refundOrderSchema = z.object({ reason: z.string().trim().min(5).max(300), restock: z.boolean().default(false) });
export type RefundOrderInput = z.infer<typeof refundOrderSchema>;

export type QuoteInput = z.infer<typeof quoteSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type CustomerOrderListQuery = z.infer<typeof customerOrderListQuery>;
export type AdminOrderListQuery = z.infer<typeof adminOrderListQuery>;

export const upiPaidSchema = z.object({ reference: z.string().trim().max(60).optional() });
export const deliverInsteadSchema = z.object({ addressId: z.string().min(1) });
export const confirmPaymentSchema = z.object({ reference: z.string().trim().max(60).optional() });
export const handOverSchema = z.object({ code: z.string().trim().regex(/^\d{4}$/, "The pickup code is 4 digits"), reference: z.string().trim().max(60).optional() });


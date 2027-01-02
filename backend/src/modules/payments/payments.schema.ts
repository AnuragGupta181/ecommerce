import { z } from "zod";
import { razorpayPayment, razorpayRefund } from "../../integrations/payments/razorpay.driver.js";

/** What Razorpay's checkout window hands the client after a payment. */
export const confirmOnlinePaymentSchema = z.object({
  paymentId: z.string().regex(/^pay_[A-Za-z0-9]{1,40}$/, "Not a Razorpay payment id"),
  signature: z.string().regex(/^[0-9a-f]{64}$/, "Not a Razorpay signature"),
});
export type ConfirmOnlinePaymentInput = z.infer<typeof confirmOnlinePaymentSchema>;

/** Only the events we act on carry a payload we check; every other event is acknowledged and dropped. */
export const webhookEvent = z.discriminatedUnion("event", [
  z.object({ event: z.enum(["payment.captured", "order.paid", "payment.failed"]), payload: z.object({ payment: z.object({ entity: razorpayPayment }) }) }),
  z.object({ event: z.enum(["refund.processed", "refund.failed"]), payload: z.object({ refund: z.object({ entity: razorpayRefund }) }) }),
]);
export const webhookName = z.object({ event: z.string() });
export const HANDLED_EVENTS: readonly string[] = ["payment.captured", "order.paid", "payment.failed", "refund.processed", "refund.failed"];

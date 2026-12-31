import { formatINR } from "../../../shared/utils/money.js";
import type { EmailContent } from "./types.js";

type OrderPayment = { orderNumber: string; customerName: string; amount: number; reference?: string | null };

/** The shop saw the customer's UPI payment, or (once Razorpay is in) the gateway captured it. */
export function paymentReceived({ orderNumber, customerName, amount, reference }: OrderPayment): EmailContent {
  return {
    template: "payment_received",
    subject: `Payment received for ${orderNumber}`,
    heading: "We received your payment",
    greeting: `Hi ${customerName},`,
    details: [
      ["Order ID", orderNumber],
      ["Amount", formatINR(amount)],
      ["Reference", reference],
    ],
  };
}

/** For the Razorpay webhook. Not sent yet: no online gateway exists (docs/PLAN.md, step 4). */
export function paymentFailed({ orderNumber, customerName, amount, reason }: OrderPayment & { reason?: string | null }): EmailContent {
  return {
    template: "payment_failed",
    subject: `Payment failed for ${orderNumber}`,
    heading: "Your payment did not go through",
    greeting: `Hi ${customerName},`,
    lines: ["Your order is not paid yet. Open it in the app to try again or choose another way to pay."],
    details: [
      ["Order ID", orderNumber],
      ["Amount", formatINR(amount)],
      ["Reason", reason],
    ],
    closing: ["If money left your account, your bank normally returns it by itself. Write to us if it does not."],
  };
}

/** For Razorpay refunds. Not sent yet, like `paymentFailed`. */
export function refundIssued({ orderNumber, customerName, amount, reference }: OrderPayment): EmailContent {
  return {
    template: "refund_issued",
    subject: `Refund issued for ${orderNumber}`,
    heading: "Your refund is on its way",
    greeting: `Hi ${customerName},`,
    details: [
      ["Order ID", orderNumber],
      ["Refund", formatINR(amount)],
      ["Reference", reference],
    ],
    closing: ["It goes back to the account or card you paid with. Your bank decides how long it takes to show."],
  };
}

import { formatINR } from "../../../shared/utils/money.js";
import type { EmailContent } from "./types.js";

type OrderPayment = { orderNumber: string; customerName: string; amount: number; reference?: string | null };

/** The shop saw the customer's UPI payment, or Razorpay captured the online payment. */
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

/** Razorpay could not take the payment. The customer can still try again until the order's deadline. */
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

/** An online payment is going back to the customer. */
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

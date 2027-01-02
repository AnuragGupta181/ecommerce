import { createHmac, timingSafeEqual } from "node:crypto";

export function hmacHex(message: string | Buffer, secret: string) {
  return createHmac("sha256", secret).update(message).digest("hex");
}

function matches(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Razorpay signs the exact bytes it sent, so this needs the raw body, never re-serialised JSON. */
export function validWebhookSignature(rawBody: Buffer, signature: string, secret: string) {
  return matches(signature, hmacHex(rawBody, secret));
}

/** What the checkout window returns after a payment. `orderId` must be ours, not the one the browser sent. */
export function validCheckoutSignature(input: { orderId: string; paymentId: string; signature: string }, secret: string) {
  return matches(input.signature, hmacHex(`${input.orderId}|${input.paymentId}`, secret));
}

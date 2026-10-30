export type CheckoutAttempt = { body: string; key: string };

const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/**
 * The Idempotency-Key for placing an order. A resend of the same order (double tap, retry after a
 * timeout) reuses the key so the server returns the first order instead of making a second;
 * any change to the order gets a fresh key, since the server rejects a key reused for other contents.
 */
export function checkoutAttempt(previous: CheckoutAttempt | null, body: unknown): CheckoutAttempt {
  const serialized = JSON.stringify(body);
  return previous?.body === serialized ? previous : { body: serialized, key: newKey() };
}

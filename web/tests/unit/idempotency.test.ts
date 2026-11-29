import { checkoutAttempt } from "@/lib/idempotency";

describe("checkoutAttempt", () => {
  const order = { addressId: "a1", paymentMethod: "COD" };

  it("reuses the key when the same order is sent again", () => {
    const first = checkoutAttempt(null, order);
    expect(checkoutAttempt(first, { ...order }).key).toBe(first.key);
  });

  it("issues a new key when the order changes", () => {
    const first = checkoutAttempt(null, order);
    expect(checkoutAttempt(first, { ...order, paymentMethod: "UPI_ON_DELIVERY" }).key).not.toBe(first.key);
  });

  it("produces keys the API accepts", () => {
    expect(checkoutAttempt(null, order).key).toMatch(/^[A-Za-z0-9_-]{8,100}$/);
  });
});

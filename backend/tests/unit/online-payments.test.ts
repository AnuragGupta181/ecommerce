import { afterEach, describe, expect, it, vi } from "vitest";
import { GatewayRejected } from "../../src/integrations/payments/payment-gateway.port.js";
import { RazorpayGateway } from "../../src/integrations/payments/razorpay.driver.js";
import { hmacHex, validCheckoutSignature, validWebhookSignature } from "../../src/integrations/payments/signature.js";
import { canCustomerCancel, canTransition } from "../../src/modules/orders/order-status.js";
import { settle } from "../../src/modules/payouts/settlement.js";

describe("Razorpay signatures", () => {
  it("accepts only the exact webhook bytes signed with our secret", () => {
    const body = Buffer.from('{"event":"payment.captured"}');
    const signature = hmacHex(body, "secret");
    expect(validWebhookSignature(body, signature, "secret")).toBe(true);
    expect(validWebhookSignature(Buffer.from('{"event": "payment.captured"}'), signature, "secret")).toBe(false);
    expect(validWebhookSignature(body, signature, "other")).toBe(false);
    expect(validWebhookSignature(body, "", "secret")).toBe(false);
  });

  it("ties a checkout signature to our order id", () => {
    const signature = hmacHex("order_1|pay_1", "secret");
    expect(validCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature }, "secret")).toBe(true);
    expect(validCheckoutSignature({ orderId: "order_2", paymentId: "pay_1", signature }, "secret")).toBe(false);
  });
});

describe("Razorpay API driver", () => {
  const gateway = new RazorpayGateway("rzp_test_x", "s3cret");
  const answer = (status: number, body: unknown) => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("creates an INR order with basic auth", async () => {
    const fetchMock = answer(200, { id: "order_1", status: "created" });
    expect(await gateway.createOrder({ amount: 12_345, receipt: "GL1-1", notes: { orderNumber: "GL1" } })).toEqual({ id: "order_1" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.razorpay.com/v1/orders");
    expect(JSON.parse(String(init.body))).toEqual({ amount: 12_345, currency: "INR", receipt: "GL1-1", notes: { orderNumber: "GL1" } });
    expect(new Headers(init.headers).get("authorization")).toBe(`Basic ${Buffer.from("rzp_test_x:s3cret").toString("base64")}`);
  });

  it("sends the idempotency key with a refund", async () => {
    const fetchMock = answer(200, { id: "rfnd_1", payment_id: "pay_1", status: "processed" });
    expect(await gateway.refund({ paymentId: "pay_1", amount: 500, idempotencyKey: "abcdefghij-0" })).toEqual({ id: "rfnd_1", paymentId: "pay_1", status: "processed" });
    expect(new Headers(fetchMock.mock.calls[0]![1].headers).get("x-refund-idempotency")).toBe("abcdefghij-0");
  });

  it("tells a refusal from an answer that may have gone through", async () => {
    answer(400, { error: { description: "Not enough balance" } });
    await expect(gateway.paymentsOf("order_1")).rejects.toBeInstanceOf(GatewayRejected);
    for (const status of [409, 429, 500]) {
      answer(status, {});
      await expect(gateway.paymentsOf("order_1")).rejects.not.toBeInstanceOf(GatewayRejected);
    }
  });
});

describe("an order waiting for its online payment", () => {
  it("can be cancelled, but never placed or moved by hand", () => {
    expect(canTransition("AWAITING_PAYMENT", "CANCELLED")).toBe(true);
    expect(canTransition("AWAITING_PAYMENT", "PLACED")).toBe(false);
    expect(canTransition("AWAITING_PAYMENT", "CONFIRMED")).toBe(false);
    expect(canCustomerCancel("AWAITING_PAYMENT")).toBe(true);
  });
});

describe("settling online orders", () => {
  const sale = { itemsTotal: 100_000, deliveryFee: 0, payable: 100_000, commissionAmount: 10_000, vendorEarning: 90_000 };

  it("pays the shop its full earning; the gateway fee is the company's", () => {
    expect(settle([{ ...sale, online: { membershipUsed: 0 } }], [], 1000)).toMatchObject({ vendorEarning: 90_000, collectedByVendor: 0, chargesAmount: 0, netAmount: 90_000 });
  });

  it("counts what the customer paid from a membership as already with the shop", () => {
    expect(settle([{ ...sale, online: { membershipUsed: 30_000 } }], [], 1000).netAmount).toBe(60_000);
  });

  it("nets cash orders, online orders and charges together", () => {
    expect(settle([sale, { ...sale, online: { membershipUsed: 0 } }], [], 1000, [], [{ amount: 2_360 }]).netAmount).toBe(-10_000 + 90_000 - 2_360);
  });
});

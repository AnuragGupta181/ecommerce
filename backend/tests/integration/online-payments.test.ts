import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { memoryGateway } from "../../src/integrations/payments/payment-gateway.js";
import type { GatewayPayment } from "../../src/integrations/payments/payment-gateway.port.js";
import { hmacHex } from "../../src/integrations/payments/signature.js";
import { transitionOrder } from "../../src/modules/orders/order-transitions.js";
import { sweepPayments } from "../../src/modules/payments/payments.service.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_POINT, unique } from "../helpers.js";

const gateway = memoryGateway!;
const PRICE = 50_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SYSTEM = { id: "system", role: "SYSTEM" as const };

let admin: Awaited<ReturnType<typeof createUserSession>>;
let customer: Awaited<ReturnType<typeof createUserSession>>;
let vendor: Awaited<ReturnType<typeof createVendorSession>>;
let variantId: string;
let listingId: string;
let addressId: string;

const stockOf = async () => (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: listingId } })).stock;
const orderRow = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, include: { onlinePayment: { include: { refunds: true } } } });
const enable = (onlinePaymentEnabled: boolean) => api().patch("/api/v1/admin/settings").set(admin.auth).send({ onlinePaymentEnabled }).expect(200);
const place = (body: object = {}) => api().post("/api/v1/orders").set(customer.auth).send({ paymentMethod: "ONLINE", addressId, items: [{ variantId, quantity: 1 }], branchId: vendor.branchId, ...body });
const start = (id: string) => api().post(`/api/v1/orders/${id}/payment`).set(customer.auth);

function webhook(event: string, payload: object, secret = "vitest-webhook-secret") {
  const body = JSON.stringify({ entity: "event", event, payload });
  return api().post("/api/v1/payments/razorpay/webhook").set("content-type", "application/json").set("x-razorpay-signature", hmacHex(body, secret)).send(body);
}
const entity = (p: GatewayPayment) => ({ payment: { entity: { id: p.id, order_id: p.orderId, amount: p.amount, currency: p.currency, status: p.status, method: p.method, fee: p.fee, tax: p.tax, error_description: p.error } } });
const captured = (payment: GatewayPayment) => webhook("payment.captured", entity(payment));

/** An order with its checkout window open. */
async function waiting(body: object = {}) {
  const id: string = (await place(body).expect(201)).body.data.id;
  const { gatewayOrderId } = (await start(id).expect(200)).body.data as { gatewayOrderId: string };
  return { id, gatewayOrderId };
}
async function paid(body: object = {}) {
  const order = await waiting(body);
  const payment = gateway.pay(order.gatewayOrderId);
  await captured(payment).expect(200);
  await flushNotifications();
  return { ...order, payment };
}

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  customer = await createUserSession();
  vendor = await createVendorSession();
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Oils ") });
  const product = await api().post("/api/v1/admin/products").set(admin.auth).send({ name: unique("Mustard Oil "), categoryId: category.body.data.id, variants: [{ sku: unique("OIL-"), mrp: 60_000, price: PRICE }] });
  variantId = product.body.data.variants[0].id;
  listingId = await listAtShop(vendor, variantId, { price: PRICE, mrp: 60_000, stock: 100 });
  const address = await api().post("/api/v1/addresses").set(customer.auth).send({ name: "Asha", phone: "9876543210", line1: "12 MG Road", city: "Delhi", state: "Delhi", pincode: "110001", ...TEST_POINT });
  addressId = address.body.data.id;
});
beforeEach(() => enable(true));
afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("paying online", () => {
  it("is refused while the admin switch is off", async () => {
    await enable(false);
    expect((await place()).status).toBe(400);
    expect((await api().get("/api/v1/settings")).body.data.onlinePaymentEnabled).toBe(false);
  });

  it("holds the stock but hides the order from the shop until it is paid", async () => {
    const before = await stockOf();
    const { id, gatewayOrderId } = await waiting();
    expect(await stockOf()).toBe(before - 1);
    expect(await orderRow(id)).toMatchObject({ status: "AWAITING_PAYMENT", paymentStatus: "PENDING", invoiceNumber: null });
    expect((await api().get(`/api/v1/vendor/orders/${id}`).set(vendor.auth)).status).toBe(404);
    expect((await api().patch(`/api/v1/vendor/orders/${id}/status`).set(vendor.auth).send({ status: "CONFIRMED" })).status).toBe(404);
    expect((await api().patch(`/api/v1/admin/orders/${id}/status`).set(admin.auth).send({ status: "PLACED" })).status).toBe(409);
    await flushNotifications();
    expect(await prisma.notificationLog.count({ where: { orderId: id } })).toBe(0);

    const payment = gateway.pay(gatewayOrderId);
    await captured(payment).expect(200);
    await flushNotifications();
    const order = await orderRow(id);
    expect(order).toMatchObject({ status: "PLACED", paymentStatus: "PAID", gatewayFee: 1_180, paymentDueAt: null });
    expect(order.invoiceNumber).not.toBeNull();
    expect((await api().get(`/api/v1/vendor/orders/${id}`).set(vendor.auth)).status).toBe(200);
    expect(await prisma.notificationLog.count({ where: { orderId: id, template: "order_placed_vendor" } })).toBe(1);
  });

  it("reopens the same payment and never shows it to someone else", async () => {
    const { id, gatewayOrderId } = await waiting();
    const again = await Promise.all([start(id), start(id)]);
    expect(again.map((res) => res.body.data.gatewayOrderId)).toEqual([gatewayOrderId, gatewayOrderId]);
    const other = await createUserSession();
    expect((await api().post(`/api/v1/orders/${id}/payment`).set(other.auth)).status).toBe(404);
  });

  it("places the order once when the same webhook comes many times at once", async () => {
    const { id, gatewayOrderId } = await waiting();
    const payment = gateway.pay(gatewayOrderId);
    const results = await Promise.all([captured(payment), captured(payment), webhook("order.paid", entity(payment)), captured(payment)]);
    expect(results.map((res) => res.status)).toEqual([200, 200, 200, 200]);
    await flushNotifications();
    const order = await orderRow(id);
    expect(order.onlinePayment!.refunds).toHaveLength(0);
    expect(await prisma.orderStatusHistory.count({ where: { orderId: id, status: "PLACED" } })).toBe(1);
  });

  it("rejects a webhook with a wrong signature and ignores a wrong amount", async () => {
    const { id, gatewayOrderId } = await waiting();
    const payment = gateway.pay(gatewayOrderId);
    expect((await webhook("payment.captured", entity(payment), "wrong")).status).toBe(401);
    await captured({ ...payment, amount: 100 }).expect(200);
    expect((await orderRow(id)).status).toBe("AWAITING_PAYMENT");
    await webhook("payment.dispute.created", {}).expect(200);
  });

  it("keeps waiting after a failed attempt, emails once, and accepts the next one", async () => {
    const { id, gatewayOrderId } = await waiting();
    const since = new Date();
    for (let i = 0; i < 2; i += 1) await webhook("payment.failed", entity(gateway.pay(gatewayOrderId, { status: "failed", fee: null, tax: null, error: "Bank declined" }))).expect(200);
    await flushNotifications();
    const view = (await api().get(`/api/v1/orders/${id}`).set(customer.auth)).body.data;
    expect(view).toMatchObject({ status: "AWAITING_PAYMENT", onlinePayment: { paid: false, lastError: "Bank declined" }, actions: { canPayOnline: true, canCancel: true } });
    expect(view).not.toHaveProperty("gatewayFee");
    expect(await prisma.notificationLog.count({ where: { template: "payment_failed", createdAt: { gte: since } } })).toBe(1);
    await captured(gateway.pay(gatewayOrderId)).expect(200);
    expect((await orderRow(id)).status).toBe("PLACED");
  });

  it("confirms from the checkout window only what Razorpay itself confirms", async () => {
    const { id, gatewayOrderId } = await waiting();
    const confirm = (paymentId: string, secret: string) => api().post(`/api/v1/orders/${id}/payment/confirm`).set(customer.auth).send({ paymentId, signature: hmacHex(`${gatewayOrderId}|${paymentId}`, secret) });
    expect((await confirm("pay_fake", "guess")).status).toBe(400);
    // Well signed, but Razorpay has not captured anything.
    expect((await confirm("pay_fake", "vitest-key-secret")).body.data.onlinePayment.paid).toBe(false);
    gateway.pay(gatewayOrderId, { id: "pay_Real1" });
    expect((await confirm("pay_Real1", "vitest-key-secret")).body.data).toMatchObject({ status: "PLACED", onlinePayment: { paid: true, method: "upi" } });
  });
});

describe("unpaid orders", () => {
  it("are closed after the deadline, give the stock back and count against nobody", async () => {
    const late = new Date(Date.now() + 16 * 60_000);
    // Orders other tests left waiting would give their stock back in our sweep.
    await sweepPayments(late);
    const before = await stockOf();
    const { id, gatewayOrderId } = await waiting();
    await sweepPayments(late);
    await flushNotifications();
    expect(await orderRow(id)).toMatchObject({ status: "CANCELLED", cancelCause: "UNPAID" });
    expect(await stockOf()).toBe(before);
    expect((await api().get(`/api/v1/vendor/orders/${id}`).set(vendor.auth)).status).toBe(404);
    expect(await prisma.notificationLog.count({ where: { orderId: id, recipientType: "VENDOR" } })).toBe(0);
    expect((await start(id)).status).toBe(409);

    // The money comes after all: it goes straight back.
    const payment = gateway.pay(gatewayOrderId);
    await captured(payment).expect(200);
    await flushNotifications();
    const order = await orderRow(id);
    expect(order).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED" });
    expect(order.onlinePayment!.refunds).toMatchObject([{ gatewayPaymentId: payment.id, amount: payment.amount, status: "PENDING" }]);
  });

  it("are placed by the sweep when the webhook got lost", async () => {
    const { id, gatewayOrderId } = await waiting();
    gateway.pay(gatewayOrderId);
    await sweepPayments(new Date(Date.now() + 16 * 60_000));
    expect((await orderRow(id)).status).toBe("PLACED");
  });

  it("never lose money when a cancel and a payment arrive together", async () => {
    for (let i = 0; i < 5; i += 1) {
      const { id, gatewayOrderId } = await waiting();
      const payment = gateway.pay(gatewayOrderId);
      await Promise.all([captured(payment), api().post(`/api/v1/orders/${id}/cancel`).set(customer.auth).send({ reason: "Changed my mind" })]);
      await flushNotifications();
      const order = await orderRow(id);
      expect(order.onlinePayment!.refunds).toHaveLength(order.status === "CANCELLED" ? 1 : 0);
      expect(order.paymentStatus).toBe(order.status === "CANCELLED" ? "REFUNDED" : "PAID");
    }
  });
});

describe("refunds", () => {
  it("go back to the customer when a paid order is cancelled, and finish by webhook", async () => {
    const { id, payment } = await paid();
    await api().patch(`/api/v1/vendor/orders/${id}/status`).set(vendor.auth).send({ status: "CANCELLED", note: "Out of stock" }).expect(200);
    await flushNotifications();
    const [refund] = (await orderRow(id)).onlinePayment!.refunds;
    expect(refund).toMatchObject({ status: "PENDING", amount: payment.amount });
    const done = { refund: { entity: { id: refund!.gatewayRefundId, payment_id: payment.id, status: "processed" } } };
    await webhook("refund.processed", done).expect(200);
    await webhook("refund.processed", done).expect(200);
    const view = (await api().get(`/api/v1/orders/${id}`).set(customer.auth)).body.data;
    expect(view).toMatchObject({ paymentStatus: "REFUNDED", onlinePayment: { refund: { amount: payment.amount, done: true } } });
  });

  it("retry with the same key after a lost answer and a new key after a refusal, paying back once", async () => {
    for (const failure of ["network", "rejected"] as const) {
      const { id, payment } = await paid();
      gateway.failNextRefund = failure;
      await api().post(`/api/v1/orders/${id}/cancel`).set(customer.auth).send({ reason: "Ordered by mistake" }).expect(200);
      await flushNotifications();
      expect((await orderRow(id)).onlinePayment!.refunds).toMatchObject([{ status: "REQUESTED", attempts: failure === "rejected" ? 1 : 0 }]);
      await sweepPayments();
      expect((await orderRow(id)).onlinePayment!.refunds).toMatchObject([{ status: "PENDING" }]);
      expect([...gateway.refunds.values()].filter((row) => row.paymentId === payment.id)).toHaveLength(1);
    }
  });

  it("send back a second payment for the same order and keep the first", async () => {
    const { id, gatewayOrderId } = await paid();
    const second = gateway.pay(gatewayOrderId);
    await captured(second).expect(200);
    await flushNotifications();
    const order = await orderRow(id);
    expect(order).toMatchObject({ status: "PLACED", paymentStatus: "PAID" });
    expect(order.onlinePayment!.refunds).toMatchObject([{ gatewayPaymentId: second.id }]);
  });
});

describe("settling with the shop", () => {
  let shop: typeof vendor;
  const day = (at: number) => new Date(at).toISOString().slice(0, 10);
  const period = { from: day(Date.now() - 20 * DAY_MS), to: day(Date.now() + DAY_MS) };
  const preview = async () => (await api().get(`/api/v1/admin/payouts/preview/${shop.vendorId}?from=${period.from}&to=${period.to}`).set(admin.auth).expect(200)).body.data;
  const settleAll = () => api().post("/api/v1/admin/payouts").set(admin.auth).send({ vendorId: shop.vendorId, ...period }).expect(201);
  const refund = (id: string, body: object = { reason: "Bottle was broken" }) => api().post(`/api/v1/admin/orders/${id}/refund`).set(admin.auth).send(body);
  async function delivered(daysAgo: number) {
    const order = await paid({ branchId: shop.branchId });
    await prisma.order.update({ where: { id: order.id }, data: { status: "OUT_FOR_DELIVERY" } });
    await transitionOrder(order.id, "DELIVERED", { actor: SYSTEM });
    await prisma.order.update({ where: { id: order.id }, data: { deliveredAt: new Date(Date.now() - daysAgo * DAY_MS) } });
    return orderRow(order.id);
  }
  beforeEach(async () => {
    shop = await createVendorSession();
    await listAtShop(shop, variantId, { price: PRICE, mrp: 60_000, stock: 20 });
    await api().patch("/api/v1/vendor/profile").set(shop.auth).send({ onlineReturn: false }).expect(200);
  });

  it("holds the money for a week, then pays the full earning", async () => {
    const order = await delivered(6);
    expect(await preview()).toMatchObject({ orderCount: 0, onHold: { orderCount: 1, amount: order.vendorEarning } });
    await prisma.order.update({ where: { id: order.id }, data: { deliveredAt: new Date(Date.now() - 8 * DAY_MS) } });
    expect(await preview()).toMatchObject({ orderCount: 1, collectedByVendor: 0, chargesAmount: 0, netAmount: order.vendorEarning, onHold: { orderCount: 0 } });
  });

  it("charges the gateway fee for the shop's own cancel, not for the customer's", async () => {
    const byCustomer = await paid({ branchId: shop.branchId });
    await api().post(`/api/v1/orders/${byCustomer.id}/cancel`).set(customer.auth).send({ reason: "Changed my mind" }).expect(200);
    expect(await preview()).toMatchObject({ chargesAmount: 0 });
    const byShop = await paid({ branchId: shop.branchId });
    await api().patch(`/api/v1/vendor/orders/${byShop.id}/status`).set(shop.auth).send({ status: "CANCELLED", note: "Out of stock" }).expect(200);
    expect(await preview()).toMatchObject({ chargesAmount: 1_180, netAmount: -1_180 });
  });

  it("lets only the admin refund a delivered order, and the shop's next payout pays for it", async () => {
    const order = await delivered(8);
    const payout = (await settleAll()).body.data;
    expect(payout.netAmount).toBe(order.vendorEarning);
    const path = `orders/${order.id}/status`;
    expect((await api().patch(`/api/v1/vendor/${path}`).set(shop.auth).send({ status: "RETURNED" })).status).toBe(409);
    expect((await api().post(`/api/v1/admin/orders/${order.id}/refund`).set(shop.auth).send({ reason: "Trying my luck" })).status).toBe(403);
    const listing = () => prisma.branchVariantStock.findFirstOrThrow({ where: { branchId: shop.branchId } });
    const stock = (await listing()).stock;

    const res = await refund(order.id).expect(200);
    await flushNotifications();
    expect(res.body.data).toMatchObject({ status: "RETURNED", canRefundOnline: false });
    expect(await orderRow(order.id)).toMatchObject({ paymentStatus: "REFUNDED", onlinePayment: { refunds: [{ status: "PENDING", reason: "Bottle was broken" }] } });
    expect((await listing()).stock).toBe(stock);
    expect((await refund(order.id)).status).toBe(400);
    expect(await preview()).toMatchObject({ orderCount: 0, chargesAmount: order.vendorEarning + order.gatewayFee, netAmount: -(order.vendorEarning + order.gatewayFee) });
    const next = (await settleAll()).body.data;
    expect(next.charges).toHaveLength(2);
    expect(await preview()).toMatchObject({ chargesAmount: 0 });
  });
});

describe("a shop's return rules", () => {
  it("are shown before buying and stay with the order, whatever the shop changes later", async () => {
    const shop = await createVendorSession();
    await listAtShop(shop, variantId, { price: PRICE, mrp: 60_000, stock: 20 });
    const rules = (body: object) => api().patch("/api/v1/vendor/profile").set(shop.auth).send(body).expect(200);
    await rules({ onlineReturn: false, refundAtShop: false });
    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send({ addressId, items: [{ variantId, quantity: 1 }], branchId: shop.branchId }).expect(200);
    expect(quote.body.data.shop.returns).toEqual({ online: false, replaceAtShop: true, refundAtShop: false });

    const id: string = (await place({ branchId: shop.branchId, paymentMethod: "COD" }).expect(201)).body.data.id;
    await rules({ onlineReturn: true });
    await prisma.order.update({ where: { id }, data: { status: "DELIVERED", deliveredAt: new Date() } });
    const view = (await api().get(`/api/v1/orders/${id}`).set(customer.auth)).body.data;
    expect(view).toMatchObject({ returns: { online: false, replaceAtShop: true, refundAtShop: false }, actions: { canReturn: false } });
    expect((await api().post(`/api/v1/orders/${id}/return`).set(customer.auth).send({ reason: "Not what I wanted" })).status).toBe(409);
  });
});

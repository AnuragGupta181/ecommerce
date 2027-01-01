import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { sweepPickups } from "../../src/modules/orders/pickup.service.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_POINT, unique } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type VendorSession = Awaited<ReturnType<typeof createVendorSession>>;

let admin: Session;
let customer: Session;
let vendor: VendorSession;
let variantId: string;
let listingId: string;
let addressId: string;

const PRICE = 12_000;
const stockOf = async () => (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: listingId } })).stock;
const place = (body: object) =>
  api().post("/api/v1/orders").set(customer.auth).send({ fulfilment: "PICKUP", paymentMethod: "PAY_AT_SHOP", items: [{ variantId, quantity: 1 }], branchId: vendor.branchId, ...body });
const vendorStatus = (orderId: string, status: string) => api().patch(`/api/v1/vendor/orders/${orderId}/status`).set(vendor.auth).send({ status });

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  customer = await createUserSession();
  vendor = await createVendorSession({ minDeliveryFee: 3_000, freeDeliveryAbove: null });
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Sweets ") });
  const product = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: unique("Kaju Katli "), categoryId: category.body.data.id, variants: [{ sku: unique("KK-"), mrp: 15_000, price: PRICE }] });
  variantId = product.body.data.variants[0].id;
  listingId = await listAtShop(vendor, variantId, { price: PRICE, mrp: 15_000, stock: 20 });
  const address = await api()
    .post("/api/v1/addresses")
    .set(customer.auth)
    .send({ name: "Neha", phone: "9876543210", line1: "9 Janpath", city: "Delhi", state: "Delhi", pincode: "110001", ...TEST_POINT });
  addressId = address.body.data.id;
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("placing a pickup", () => {
  it("quotes no delivery fee and needs no address", async () => {
    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send({ fulfilment: "PICKUP", items: [{ variantId, quantity: 1 }], branchId: vendor.branchId }).expect(200);
    expect(quote.body.data.summary).toMatchObject({ deliveryFee: 0, payable: PRICE });
    const res = await place({});
    expect(res.status).toBe(201);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(order).toMatchObject({ fulfilment: "PICKUP", deliveryFee: 0, paymentMethod: "PAY_AT_SHOP" });
    expect(order.pickupCode).toMatch(/^\d{4}$/);
  });

  it("refuses delivery payment methods for a pickup and pickup methods for a delivery", async () => {
    expect((await place({ paymentMethod: "COD" })).status).toBe(422);
    expect((await place({ fulfilment: "DELIVERY", paymentMethod: "PAY_AT_SHOP", addressId })).status).toBe(422);
  });
});

describe("the shop side", () => {
  let orderId: string;

  beforeAll(async () => {
    orderId = (await place({})).body.data.id;
  });

  it("marks it ready, which sends the code to the customer, and cannot give it to a rider", async () => {
    const rider = await prisma.rider.create({ data: { name: "Pickup Rider", phone: `+917${Date.now().toString().slice(-9)}`, email: "pickup.rider@test.local", vendorId: vendor.vendorId } });
    expect((await api().patch(`/api/v1/vendor/orders/${orderId}/assign-rider`).set(vendor.auth).send({ riderId: rider.id })).status).toBe(400);
    const ready = await vendorStatus(orderId, "READY_FOR_PICKUP");
    expect(ready.status).toBe(200);
    expect(ready.body.data.allowedTransitions).toEqual(["CANCELLED"]);
    expect(ready.body.data.pickupCode).toBeUndefined();
    await flushNotifications();
    expect(await prisma.notificationLog.count({ where: { orderId, template: "pickup_ready" } })).toBe(1);
  });

  it("lists it at the counter and hands it over only with the right code", async () => {
    const list = await api().get(`/api/v1/vendor/pos/pickups?branchId=${vendor.branchId}`).set(vendor.auth).expect(200);
    expect(list.body.data.map((row: { id: string }) => row.id)).toContain(orderId);
    expect(list.body.data[0].pickupCode).toBeUndefined();
    expect((await vendorStatus(orderId, "DELIVERED")).status).toBeGreaterThanOrEqual(400);
    const { pickupCode } = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    const wrong = pickupCode === "1234" ? "4321" : "1234";
    expect((await api().post(`/api/v1/vendor/orders/${orderId}/hand-over`).set(vendor.auth).send({ code: wrong })).status).toBe(400);
    const done = await api().post(`/api/v1/vendor/orders/${orderId}/hand-over`).set(vendor.auth).send({ code: pickupCode, reference: "cash" });
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID" });
  });
});

describe("paying the shop's UPI first", () => {
  it("records the customer's claim and lets the shop confirm it", async () => {
    const quoteFor = () => api().post("/api/v1/orders/quote").set(customer.auth).send({ fulfilment: "PICKUP", items: [{ variantId, quantity: 1 }], branchId: vendor.branchId }).expect(200);
    await prisma.vendor.update({ where: { id: vendor.vendorId }, data: { counterUpi: null, payoutUpi: null } });
    expect((await quoteFor()).body.data.upiToShop).toBe(false);
    const refused = await place({ paymentMethod: "UPI_TO_SHOP" });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("SHOP_UNAVAILABLE");

    await prisma.vendor.update({ where: { id: vendor.vendorId }, data: { counterUpi: "shop@okicici" } });
    expect((await quoteFor()).body.data.upiToShop).toBe(true);
    const placed = await place({ paymentMethod: "UPI_TO_SHOP" });
    const view = await api().get(`/api/v1/orders/${placed.body.data.id}`).set(customer.auth).expect(200);
    expect(view.body.data.pickup).toMatchObject({ shopUpi: "shop@okicici", paid: false });
    expect(view.body.data.pickup.code).toMatch(/^\d{4}$/);
    expect(view.body.data.pickup.shopPoint).toEqual(TEST_POINT);
    expect(view.body.data.timeline.map((step: { status: string }) => step.status)).toContain("READY_FOR_PICKUP");

    const claimed = await api().post(`/api/v1/orders/${placed.body.data.id}/upi-paid`).set(customer.auth).send({ reference: "UTR123" }).expect(200);
    expect(claimed.body.data.pickup.paymentClaimed).toBe(true);
    const confirmed = await api().post(`/api/v1/vendor/orders/${placed.body.data.id}/confirm-payment`).set(vendor.auth).send({}).expect(200);
    expect(confirmed.body.data.paymentStatus).toBe("PAID");
  });
});

describe("pickups that are not collected", () => {
  const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);

  it("reminds an unpaid pickup, then cancels it and puts the stock back", async () => {
    const placed = await place({});
    const id = placed.body.data.id as string;
    const afterOrder = await stockOf();
    await prisma.order.update({ where: { id }, data: { createdAt: ago(2.5) } });
    await sweepPickups(new Date(), { vendorId: vendor.vendorId });
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).pickupReminderAt).not.toBeNull();
    await prisma.order.update({ where: { id }, data: { createdAt: ago(5) } });
    await sweepPickups(new Date(), { vendorId: vendor.vendorId });
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe("CANCELLED");
    expect(await stockOf()).toBe(afterOrder + 1);
  });

  it("says on the public shop page where each branch is", async () => {
    const { slug } = await prisma.vendor.findUniqueOrThrow({ where: { id: vendor.vendorId }, select: { slug: true } });
    const res = await api().get(`/api/v1/vendors/${slug}`).expect(200);
    expect(res.body.data.branches[0]).toMatchObject({ ...TEST_POINT, address: "1 Test Market", city: "New Delhi", state: "Delhi", pincode: "110001" });
  });

  it("asks the shop to deliver a paid pickup left too long", async () => {
    const placed = await place({});
    const id = placed.body.data.id as string;
    await api().post(`/api/v1/vendor/orders/${id}/confirm-payment`).set(vendor.auth).send({}).expect(200);
    await vendorStatus(id, "READY_FOR_PICKUP").expect(200);
    await prisma.order.update({ where: { id }, data: { readyAt: ago(49), createdAt: ago(50) } });
    await sweepPickups(new Date(), { vendorId: vendor.vendorId });
    const order = await prisma.order.findUniqueOrThrow({ where: { id } });
    expect(order.status).toBe("READY_FOR_PICKUP");
    expect(order.pickupOverdueAt).not.toBeNull();
  });

  it("turns a pickup into a delivery: free when paid, cash on delivery with the fee when not", async () => {
    const unpaid = (await place({})).body.data.id as string;
    const converted = await api().post(`/api/v1/orders/${unpaid}/deliver-instead`).set(customer.auth).send({ addressId });
    expect(converted.status).toBe(200);
    expect(converted.body.data).toMatchObject({ fulfilment: "DELIVERY", paymentMethod: "COD", pickup: null });
    expect(converted.body.data.deliveryFee).toBeGreaterThan(0);
    expect(converted.body.data.payable).toBe(PRICE + converted.body.data.deliveryFee);

    const paid = (await place({})).body.data.id as string;
    await api().post(`/api/v1/vendor/orders/${paid}/confirm-payment`).set(vendor.auth).send({}).expect(200);
    const free = await api().post(`/api/v1/orders/${paid}/deliver-instead`).set(customer.auth).send({ addressId }).expect(200);
    expect(free.body.data).toMatchObject({ fulfilment: "DELIVERY", deliveryFee: 0, payable: PRICE });
  });
});

describe("first-order offers", () => {
  it("drops first-order coupons from the offers list once the customer has ordered", async () => {
    const code = unique("FIRST").replace(/[^A-Z0-9]/gi, "").slice(0, 20).toUpperCase();
    await api().post("/api/v1/admin/coupons").set(admin.auth).send({ code, type: "FLAT", value: 5_000, firstOrderOnly: true }).expect(201);
    const codes = async (auth?: Record<string, string>) => {
      const req = api().get("/api/v1/coupons");
      const res = await (auth ? req.set(auth) : req).expect(200);
      return (res.body.data as { code: string }[]).map((coupon) => coupon.code);
    };

    expect(await codes()).toContain(code);
    expect(await codes((await createUserSession()).auth)).toContain(code);
    await place({});
    expect(await codes(customer.auth)).not.toContain(code);
  });
});

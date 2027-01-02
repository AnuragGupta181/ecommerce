import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { lapseReturns } from "../../src/modules/returns/returns.service.js";
import { hashPassword } from "../../src/shared/utils/password.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_PASSWORD, TEST_POINT, unique } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type Auth = Record<string, string>;

let admin: Session;
let customer: Session;
let vendor: Awaited<ReturnType<typeof createVendorSession>>;
let staff: Auth;
let addressId: string;
let riderId: string;
let parentId: string;
let categoryId: string;
let shirt: { productId: string; variantId: string; listingId: string };
let milk: { productId: string; variantId: string; listingId: string };

const PHOTO = "https://photos.test/returns/a.webp";
const PIN = "4321";
const stockOf = async (id: string) => (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id } })).stock;
const coinsOf = async () => (await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } })).coinBalance;

async function addProduct(name: string, category: string, price: number, extra: object = {}) {
  const res = await api().post("/api/v1/admin/products").set(admin.auth).send({ name: unique(name), categoryId: category, variants: [{ sku: unique("R-"), mrp: price, price }], ...extra }).expect(201);
  const variantId = res.body.data.variants[0].id as string;
  return { productId: res.body.data.id as string, variantId, listingId: await listAtShop(vendor, variantId, { price, mrp: price, stock: 50, costPrice: 100 }) };
}

/** A delivered order, through the real steps. */
async function delivered(items: { variantId: string; quantity: number }[], extra: object = {}) {
  const placed = await api().post("/api/v1/orders").set(customer.auth).send({ addressId, paymentMethod: "COD", items, branchId: vendor.branchId, ...extra });
  expect(placed.status, JSON.stringify(placed.body)).toBe(201);
  const id = placed.body.data.id as string;
  const status = (to: string) => api().patch(`/api/v1/vendor/orders/${id}/status`).set(vendor.auth).send({ status: to }).expect(200);
  await status("CONFIRMED");
  await api().patch(`/api/v1/vendor/orders/${id}/assign-rider`).set(vendor.auth).send({ riderId }).expect(200);
  await status("OUT_FOR_DELIVERY");
  await status("DELIVERED");
  return view(id);
}

const view = async (id: string) => (await api().get(`/api/v1/orders/${id}`).set(customer.auth).expect(200)).body.data;
const ask = (orderId: string, body: object) => api().post(`/api/v1/orders/${orderId}/return`).set(customer.auth).send({ reason: "CHANGED_MIND", wish: "REFUND", ...body });
const accept = (id: string, body: object, auth: Auth = vendor.auth) => api().post(`/api/v1/vendor/returns/${id}/accept`).set(auth).send(body);
const reject = (id: string, auth: Auth = vendor.auth) => api().post(`/api/v1/vendor/returns/${id}/reject`).set(auth).send({ reason: "The item is fine" });

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  customer = await createUserSession();
  vendor = await createVendorSession({ minDeliveryFee: 2_000, freeDeliveryAbove: null });
  await api().post("/api/v1/vendor/profile/pin").set(vendor.auth).send({ pin: PIN }).expect(200);
  const email = `${unique("staff")}@test.local`;
  await prisma.user.create({ data: { name: "Counter Staff", email, role: "VENDOR", vendorId: vendor.vendorId, vendorRole: "STAFF", passwordHash: await hashPassword(TEST_PASSWORD) } });
  staff = { Authorization: `Bearer ${(await api().post("/api/v1/auth/login").send({ identifier: email, password: TEST_PASSWORD })).body.data.accessToken as string}` };

  parentId = (await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Food "), returnPolicy: "NONE", returnHours: 24 }).expect(201)).body.data.id;
  categoryId = (await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Clothes ") }).expect(201)).body.data.id;
  const dairy = (await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Dairy "), parentId }).expect(201)).body.data.id;
  shirt = await addProduct("Shirt ", categoryId, 20_000);
  milk = await addProduct("Milk ", dairy, 5_000);

  riderId = (await prisma.rider.create({ data: { name: "Rider", phone: `+917${Date.now().toString().slice(-9)}`, email: "r@test.local", vendorId: vendor.vendorId } })).id;
  addressId = (await api().post("/api/v1/addresses").set(customer.auth).send({ name: "Asha", phone: "9876543210", line1: "12 MG Road", city: "Delhi", state: "Delhi", pincode: "110001", ...TEST_POINT })).body.data.id;
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("return rules", () => {
  it("shows the rule at the product and at checkout, and lets the shop's own rule win", async () => {
    const { slug } = await prisma.product.findUniqueOrThrow({ where: { id: milk.productId } });
    const offerRule = async () => (await api().get(`/api/v1/products/${slug}`).expect(200)).body.data.variants[0].offers[0].returns;
    expect(await offerRule()).toEqual({ policy: "NONE", hours: 24 });

    const put = (auth: Auth, body: object) => api().put(`/api/v1/vendor/return-policies/${parentId}`).set(auth).send(body);
    expect((await put(staff, { policy: "REPLACE" })).status).toBe(403);
    expect((await put(vendor.auth, { policy: "REPLACE", hours: 12 })).status).toBe(400);
    await put(vendor.auth, { policy: "REPLACE", hours: 36 }).expect(200);
    expect(await offerRule()).toEqual({ policy: "REPLACE", hours: 36 });
    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send({ addressId, branchId: vendor.branchId, items: [{ variantId: milk.variantId, quantity: 1 }] }).expect(200);
    expect(quote.body.data.items[0].returns).toEqual({ policy: "REPLACE", hours: 36 });

    // The admin can take the shop's rule away.
    await api().delete(`/api/v1/admin/return-policies/${vendor.vendorId}/${parentId}`).set(admin.auth).expect(200);
    expect(await offerRule()).toEqual({ policy: "NONE", hours: 24 });
  });

  it("keeps the rule an order was sold with", async () => {
    const order = await delivered([{ variantId: milk.variantId, quantity: 1 }]);
    await api().patch(`/api/v1/admin/categories/${parentId}`).set(admin.auth).send({ returnPolicy: "REFUND" }).expect(200);
    expect((await view(order.id)).items[0].returns).toMatchObject({ policy: "NONE", hours: 24, canReturn: true });
    await api().patch(`/api/v1/admin/categories/${parentId}`).set(admin.auth).send({ returnPolicy: "NONE" }).expect(200);
    const items = [{ orderItemId: order.items[0].id, quantity: 1 }];
    expect((await ask(order.id, { items })).status).toBe(409);
    // Faulty goods always can, with a photo.
    expect((await ask(order.id, { items, reason: "DAMAGED" })).status).toBe(422);
    expect((await ask(order.id, { items, reason: "DAMAGED", photoUrl: "https://evil.test/x.png" })).status).toBe(422);
    await ask(order.id, { items, reason: "DAMAGED", photoUrl: PHOTO }).expect(200);
  });
});

describe("refunds at the counter", () => {
  it("refunds part of an order, then the rest, for exactly what was paid, and settles to nothing", async () => {
    await prisma.user.update({ where: { id: customer.user.id }, data: { coinBalance: 30 } });
    const code = unique("RT").toUpperCase().slice(0, 12);
    await api().post("/api/v1/admin/coupons").set(admin.auth).send({ code, type: "FLAT", value: 7_777, minOrderValue: 1_000, perUserLimit: 1 }).expect(201);
    const order = await delivered([{ variantId: shirt.variantId, quantity: 3 }], { couponCode: code, useCoins: true });
    const coinsBefore = await coinsOf();
    const stock = await stockOf(shirt.listingId);
    const item = order.items[0].id;

    const first = await ask(order.id, { items: [{ orderItemId: item, quantity: 2 }] }).expect(200);
    expect(first.body.data.status).toBe("RETURN_REQUESTED");
    const [open] = first.body.data.returns;
    expect(open.code).toMatch(/^\d{6}$/);
    expect((await ask(order.id, { items: [{ orderItemId: item, quantity: 1 }] })).status).toBe(409);
    // Not through the plain status button, which would repeat the delivery or refund everything.
    for (const to of ["DELIVERED", "RETURNED", "RETURN_REJECTED"]) expect((await api().patch(`/api/v1/vendor/orders/${order.id}/status`).set(vendor.auth).send({ status: to })).status).toBe(409);

    const found = await api().get(`/api/v1/vendor/returns/lookup?q=${open.code}`).set(staff).expect(200);
    expect(found.body.data.returnId).toBe(open.id);

    // The customer brought one of the two; staff need the owner's PIN, and a reference when paying by UPI.
    const one = { outcome: "REFUND", refundMode: "CASH", items: [{ orderItemId: item, quantity: 1 }] };
    expect((await accept(open.id, one, staff)).status).toBe(403);
    expect((await accept(open.id, { ...one, refundMode: "ONLINE", ownerPin: PIN }, staff)).status).toBe(400);
    const quote = await api().post(`/api/v1/vendor/returns/${open.id}/quote`).set(staff).send({ items: one.items }).expect(200);
    const paid = await accept(open.id, { ...one, ownerPin: PIN }, staff);
    expect(paid.status, JSON.stringify(paid.body)).toBe(200);
    expect(paid.body.data).toMatchObject({ status: "REFUNDED", refundMode: "CASH", refundAmount: quote.body.data.refundAmount, goodsAmount: 20_000, deliveryFee: 0 });
    expect((await accept(open.id, { ...one, ownerPin: PIN }, staff)).status).toBe(409);

    const between = await view(order.id);
    expect(between.status).toBe("DELIVERED");
    expect(between.items[0].returns.quantityLeft).toBe(2);
    // Coming back to delivered earns nothing again.
    expect(await prisma.coinTransaction.count({ where: { orderId: order.id, type: "EARN" } })).toBe(1);

    const rest = await ask(order.id, { items: [{ orderItemId: item, quantity: 2 }] }).expect(200);
    const last = await accept(rest.body.data.returns[0].id, { outcome: "REFUND", refundMode: "ONLINE", reference: "UPI12345" }).expect(200);
    const after = await view(order.id);
    expect(after).toMatchObject({ status: "RETURNED", paymentStatus: "REFUNDED" });
    expect(after.returns.every((row: { code: string | null }) => row.code === null)).toBe(true);
    expect(paid.body.data.refundAmount + last.body.data.refundAmount).toBe(order.payable);
    expect(await coinsOf()).toBe(coinsBefore + order.coinsUsed - order.coinsEarned);
    expect(await stockOf(shirt.listingId)).toBe(stock);

    const from = new Date(Date.now() - 3_600_000).toISOString();
    const preview = await api().get(`/api/v1/vendor/payouts/upcoming?from=${from}&to=${new Date().toISOString()}`).set(vendor.auth);
    expect(preview.status, JSON.stringify(preview.body)).toBe(200);
    const mine = preview.body.data;
    const sale = mine.orders.find((row: { id: string }) => row.id === order.id);
    const back = mine.returns.filter((row: { order: { id: string } }) => row.order.id === order.id).reduce((sum: number, row: { payoutAdjustment: number }) => sum + row.payoutAdjustment, 0);
    expect(sale.vendorEarning - sale.payable + back).toBe(0);
  });

  it("gives back membership money to the membership, not as cash", async () => {
    const { phone } = await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } });
    const plan = await prisma.membershipPlan.create({ data: { vendorId: vendor.vendorId, name: "Gold", deposit: 30_000, bonus: 3_000, durationDays: 90 } });
    await api().post("/api/v1/vendor/memberships").set(vendor.auth).send({ planId: plan.id, phone, name: "Asha", mode: "CASH", branchId: vendor.branchId }).expect(201);
    const order = await delivered([{ variantId: shirt.variantId, quantity: 2 }], { useMembership: true });
    expect(order.membershipUsed).toBeGreaterThan(0);
    let cash = 0;
    for (const quantity of [1, 1]) {
      const asked = await ask(order.id, { items: [{ orderItemId: order.items[0].id, quantity }] }).expect(200);
      cash += (await accept(asked.body.data.returns[0].id, { outcome: "REFUND", refundMode: "CASH" }).expect(200)).body.data.refundAmount;
    }
    expect(cash).toBe(order.payable - order.membershipUsed);
    const membership = await prisma.membership.findFirstOrThrow({ where: { planId: plan.id } });
    expect([membership.depositBalance, membership.bonusBalance]).toEqual([30_000, 3_000]);
  });

  it("adds a return after the payout to the next one", async () => {
    const order = await delivered([{ variantId: shirt.variantId, quantity: 2 }]);
    const range = () => ({ from: new Date(Date.now() - 3_600_000).toISOString(), to: new Date().toISOString() });
    await api().post("/api/v1/admin/payouts").set(admin.auth).send({ vendorId: vendor.vendorId, ...range() }).expect(201);
    const asked = await ask(order.id, { items: [{ orderItemId: order.items[0].id, quantity: 1 }] }).expect(200);
    await accept(asked.body.data.returns[0].id, { outcome: "REFUND", refundMode: "CASH" }).expect(200);
    const next = await api().post("/api/v1/admin/payouts").set(admin.auth).send({ vendorId: vendor.vendorId, ...range() }).expect(201);
    // Commission of 10% on the returned Rs 200 comes back to the shop.
    expect(next.body.data).toMatchObject({ orderCount: 0, returnCount: 1, returnAdjustment: 2_000, netAmount: 2_000 });
    expect((await api().post("/api/v1/admin/payouts").set(admin.auth).send({ vendorId: vendor.vendorId, ...range() })).status).toBe(400);
  });

  it("takes a cash refund out of the open drawer, not a UPI one", async () => {
    const shift = await api().post("/api/v1/vendor/pos/shifts/open").set(vendor.auth).send({ branchId: vendor.branchId, openingCash: 100_000 });
    expect(shift.status, JSON.stringify(shift.body)).toBe(201);
    const order = await delivered([{ variantId: shirt.variantId, quantity: 2 }]);
    for (const pay of [{ refundMode: "CASH" }, { refundMode: "ONLINE", reference: "UPI777" }]) {
      const asked = await ask(order.id, { items: [{ orderItemId: order.items[0].id, quantity: 1 }] }).expect(200);
      await accept(asked.body.data.returns[0].id, { outcome: "REFUND", ...pay }).expect(200);
    }
    const live = (await api().get(`/api/v1/vendor/pos/shifts/${shift.body.data.id}`).set(vendor.auth).expect(200)).body.data.live;
    expect(live).toMatchObject({ expectedCash: 80_000, refundsCash: 20_000, refundsOther: 20_000 + order.deliveryFee, returns: 2 });
  });
});

describe("other ways a return ends", () => {
  it("replaces from stock without touching the money, or refunds when none is left", async () => {
    const order = await delivered([{ variantId: shirt.variantId, quantity: 2 }]);
    const stock = await stockOf(shirt.listingId);
    const item = order.items[0].id;
    const asked = await ask(order.id, { items: [{ orderItemId: item, quantity: 1 }], wish: "REPLACEMENT" }).expect(200);
    await accept(asked.body.data.returns[0].id, { outcome: "REPLACE" }, staff).expect(200);
    expect(await stockOf(shirt.listingId)).toBe(stock - 1);
    expect(await view(order.id)).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID" });

    await prisma.stockBatch.updateMany({ where: { branchStockId: shirt.listingId }, data: { status: "ON_HOLD" } });
    await prisma.branchVariantStock.update({ where: { id: shirt.listingId }, data: { stock: 0 } });
    const again = await ask(order.id, { items: [{ orderItemId: item, quantity: 1 }], wish: "REPLACEMENT" }).expect(200);
    const id = again.body.data.returns[0].id;
    expect((await accept(id, { outcome: "REPLACE" })).status).toBe(409);
    await accept(id, { outcome: "REFUND", refundMode: "CASH" }).expect(200);
    expect((await view(order.id)).status).toBe("DELIVERED");
    await prisma.stockBatch.updateMany({ where: { branchStockId: shirt.listingId }, data: { status: "ACTIVE" } });
    await prisma.branchVariantStock.update({ where: { id: shirt.listingId }, data: { stock: stock - 1 } });
  });

  it("makes a refusal final for those units and pays nobody", async () => {
    const order = await delivered([{ variantId: shirt.variantId, quantity: 2 }]);
    const items = [{ orderItemId: order.items[0].id, quantity: 1 }];
    const asked = await ask(order.id, { items }).expect(200);
    const done = await reject(asked.body.data.returns[0].id, staff).expect(200);
    expect(done.body.data).toMatchObject({ status: "REJECTED", refundAmount: 0 });
    const after = await view(order.id);
    expect(after).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID" });
    expect(after.returns[0].rejectReason).toBe("The item is fine");
    expect(after.items[0].returns.quantityLeft).toBe(1);
    expect((await ask(order.id, { items: [{ ...items[0], quantity: 2 }] })).status).toBe(400);
  });

  it("refuses 'expired' when the sold batch proves otherwise, unless a photo shows another date", async () => {
    const order = await delivered([{ variantId: milk.variantId, quantity: 1 }]);
    const sold = await prisma.orderItemBatch.findFirstOrThrow({ where: { orderItemId: order.items[0].id } });
    await prisma.stockBatch.update({ where: { id: sold.batchId }, data: { expiryDate: new Date("2099-01-01") } });
    const body = { items: [{ orderItemId: order.items[0].id, quantity: 1 }], reason: "EXPIRED" };
    const refused = await ask(order.id, body);
    expect(refused.status).toBe(409);
    expect(refused.body.error.details).toEqual({ recordedExpiry: "2099-01-01", needsPhoto: true });
    await ask(order.id, { ...body, photoUrl: PHOTO }).expect(200);
    await api().post(`/api/v1/orders/${order.id}/return/cancel`).set(customer.auth).expect(200);
    expect((await view(order.id)).items[0].returns.canReturn).toBe(true);
  });

  it("closes by itself when nobody comes, and when the time to ask is over", async () => {
    const order = await delivered([{ variantId: shirt.variantId, quantity: 1 }]);
    const items = [{ orderItemId: order.items[0].id, quantity: 1 }];
    const asked = await ask(order.id, { items }).expect(200);
    const late = new Date(Date.now() + 49 * 3_600_000);
    expect(await lapseReturns({ orderId: order.id }, late)).toBe(1);
    expect(await lapseReturns({ orderId: order.id }, late)).toBe(0);
    expect((await reject(asked.body.data.returns[0].id)).status).toBe(409);
    await prisma.order.update({ where: { id: order.id }, data: { deliveredAt: new Date(Date.now() - 49 * 3_600_000) } });
    expect((await ask(order.id, { items })).status).toBe(409);
    expect((await view(order.id)).actions.canReturn).toBe(false);
  });

  it("serves a customer who came without asking, and lets the admin settle without a PIN", async () => {
    const order = await delivered([{ variantId: shirt.variantId, quantity: 1 }]);
    const found = await api().get(`/api/v1/vendor/returns/lookup?q=${order.orderNumber}`).set(staff).expect(200);
    expect(found.body.data.orders[0]).toMatchObject({ id: order.id, openReturnId: null });
    const body = { orderId: order.id, items: [{ orderItemId: order.items[0].id, quantity: 1 }], reason: "DAMAGED", wish: "REFUND" };
    const other = await createVendorSession();
    expect((await api().post("/api/v1/vendor/returns").set(other.auth).send(body)).status).toBe(404);
    const opened = await api().post("/api/v1/vendor/returns").set(staff).send(body).expect(201);
    expect(opened.body.data.refund.refundAmount).toBe(order.payable);
    expect((await api().get(`/api/v1/vendor/returns/${opened.body.data.id}`).set(other.auth)).status).toBe(404);
    expect((await api().post(`/api/v1/admin/returns/${opened.body.data.id}/accept`).set(customer.auth).send({ outcome: "REPLACE" })).status).toBe(403);
    const done = await api().post(`/api/v1/admin/returns/${opened.body.data.id}/accept`).set(admin.auth).send({ outcome: "REFUND", refundMode: "CASH" }).expect(200);
    expect(done.body.data).toMatchObject({ status: "REFUNDED", closedByRole: "ADMIN" });
  });

  it("opens one return when the customer taps twice, and pays once when staff do", async () => {
    const order = await delivered([{ variantId: shirt.variantId, quantity: 2 }]);
    const items = [{ orderItemId: order.items[0].id, quantity: 1 }];
    const asked = await Promise.all([ask(order.id, { items }), ask(order.id, { items })]);
    expect(asked.map((res) => res.status).sort()).toEqual([200, 409]);
    const { id } = (await view(order.id)).returns[0];
    const paid = await Promise.all([accept(id, { outcome: "REFUND", refundMode: "CASH" }), accept(id, { outcome: "REFUND", refundMode: "CASH" })]);
    expect(paid.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it("keeps reports, GST and dashboards working with returns in them", async () => {
    const month = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 7);
    const all = await Promise.all([
      api().get("/api/v1/vendor/reports/export?preset=this_month").set(vendor.auth),
      api().get(`/api/v1/vendor/reports/gst?month=${month}`).set(vendor.auth),
      api().get("/api/v1/vendor/profile/dashboard").set(vendor.auth),
      api().get("/api/v1/admin/dashboard").set(admin.auth),
      api().get(`/api/v1/admin/vendors/${vendor.vendorId}`).set(admin.auth),
      api().get("/api/v1/vendor/returns?status=REFUNDED").set(vendor.auth),
    ]);
    expect(all.map((res) => res.status)).toEqual([200, 200, 200, 200, 200, 200]);
  });
});

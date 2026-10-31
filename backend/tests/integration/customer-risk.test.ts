import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_POINT, unique } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type VendorSession = Awaited<ReturnType<typeof createVendorSession>>;

let admin: Session;
let vendor: VendorSession;
let variantId: string;

const PRICE = 9_000;

async function newCustomer() {
  const session = await createUserSession();
  const address = await api()
    .post("/api/v1/addresses")
    .set(session.auth)
    .send({ name: "Ravi", phone: "9876500000", line1: "4 Janpath", city: "Delhi", state: "Delhi", pincode: "110001", ...TEST_POINT });
  return { ...session, addressId: address.body.data.id as string };
}
type Customer = Awaited<ReturnType<typeof newCustomer>>;

const place = (customer: Customer, paymentMethod = "COD") =>
  api().post("/api/v1/orders").set(customer.auth).send({ paymentMethod, addressId: customer.addressId, items: [{ variantId, quantity: 1 }], branchId: vendor.branchId });

/** Places and cancels an order, dated as if the customer took a while to change their mind. */
async function placeAndCancel(customer: Customer) {
  const placed = await place(customer);
  expect(placed.status).toBe(201);
  await prisma.order.update({ where: { id: placed.body.data.id }, data: { createdAt: new Date(Date.now() - 30 * 60_000) } });
  await api().post(`/api/v1/orders/${placed.body.data.id}/cancel`).set(customer.auth).send({ reason: "Changed my mind" }).expect(200);
}

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  vendor = await createVendorSession();
  await prisma.vendor.update({ where: { id: vendor.vendorId }, data: { counterUpi: "risk@okaxis" } });
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Risk ") });
  const product = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: unique("Rasgulla "), categoryId: category.body.data.id, variants: [{ sku: unique("RG-"), mrp: 10_000, price: PRICE }] });
  variantId = product.body.data.variants[0].id;
  await listAtShop(vendor, variantId, { price: PRICE, mrp: 10_000, stock: 100 });
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("cancelling again and again", () => {
  let customer: Customer;

  beforeAll(async () => {
    customer = await newCustomer();
  });

  it("does not count a change of mind right after placing", async () => {
    const placed = await place(customer);
    await api().post(`/api/v1/orders/${placed.body.data.id}/cancel`).set(customer.auth).send({ reason: "Wrong item" }).expect(200);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: placed.body.data.id } });
    expect(order.cancelCause).toBe("CUSTOMER");
    const view = await api().get(`/api/v1/vendor/orders/${order.id}`).set(vendor.auth).expect(200);
    expect(view.body.data.customerRisk).toMatchObject({ level: "NONE", strikes: 0 });
  });

  it("shows the shop a watch badge at two cancels", async () => {
    await placeAndCancel(customer);
    await placeAndCancel(customer);
    const placed = await place(customer);
    const view = await api().get(`/api/v1/vendor/orders/${placed.body.data.id}`).set(vendor.auth).expect(200);
    expect(view.body.data.customerRisk).toMatchObject({ level: "WATCH", strikes: 2, payLater: null });
    await prisma.order.update({ where: { id: placed.body.data.id }, data: { createdAt: new Date(Date.now() - 30 * 60_000) } });
    await api().post(`/api/v1/orders/${placed.body.data.id}/cancel`).set(customer.auth).send({ reason: "Changed my mind" }).expect(200);
  });

  it("turns COD off at the third, tells the customer and offers only UPI first", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } });
    expect(user.codBlockedUntil!.getTime()).toBeGreaterThan(Date.now() + 59 * 86_400_000);
    await flushNotifications();
    expect(await prisma.notification.count({ where: { userId: customer.user.id, title: "Cash on delivery is paused" } })).toBe(1);

    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send({ addressId: customer.addressId, items: [{ variantId, quantity: 1 }], branchId: vendor.branchId }).expect(200);
    expect(quote.body.data.payLater).toMatchObject({ reason: "CANCELS" });
    const cod = await place(customer);
    expect(cod.status).toBe(409);
    expect(cod.body.error.code).toBe("PREPAID_ONLY");
    expect((await place(customer, "UPI_ON_DELIVERY")).body.error.code).toBe("PREPAID_ONLY");
    expect((await place(customer, "UPI_TO_SHOP")).status).toBe(201);
  });

  it("lets an admin lift the automatic block", async () => {
    const res = await api().delete(`/api/v1/admin/customers/${customer.user.id}/cod-block`).set(admin.auth).expect(200);
    expect(res.body.data).toMatchObject({ level: "WATCH", payLater: null });
    expect((await place(customer)).status).toBe(201);
  });
});

describe("a delivery paid by UPI first", () => {
  it("waits for the shop to confirm the money before a rider can take it", async () => {
    const customer = await newCustomer();
    const placed = await place(customer, "UPI_TO_SHOP");
    const id = placed.body.data.id as string;
    const view = await api().get(`/api/v1/orders/${id}`).set(customer.auth).expect(200);
    expect(view.body.data.upiToShop).toMatchObject({ shopUpi: "risk@okaxis", paid: false });
    expect(view.body.data.actions.canClaimUpi).toBe(true);

    const rider = await prisma.rider.create({ data: { name: "UPI Rider", phone: `+918${Date.now().toString().slice(-9)}`, email: "upi.rider@test.local", vendorId: vendor.vendorId } });
    const shopView = await api().get(`/api/v1/vendor/orders/${id}`).set(vendor.auth).expect(200);
    expect(shopView.body.data).toMatchObject({ awaitingUpi: true, canAssignRider: false });
    expect((await api().patch(`/api/v1/vendor/orders/${id}/assign-rider`).set(vendor.auth).send({ riderId: rider.id })).status).toBe(400);

    await api().post(`/api/v1/orders/${id}/upi-paid`).set(customer.auth).send({ reference: "UTR9" }).expect(200);
    await api().post(`/api/v1/vendor/orders/${id}/confirm-payment`).set(vendor.auth).send({}).expect(200);
    const sent = await api().patch(`/api/v1/vendor/orders/${id}/assign-rider`).set(vendor.auth).send({ riderId: rider.id });
    expect(sent.status).toBe(200);
    expect(sent.body.data.status).toBe("RIDER_ASSIGNED");
  });
});

describe("refusing at the door", () => {
  it("turns COD off after one refusal, and only once the goods went out", async () => {
    const customer = await newCustomer();
    const early = await place(customer);
    const tooEarly = await api().patch(`/api/v1/vendor/orders/${early.body.data.id}/status`).set(vendor.auth).send({ status: "CANCELLED", note: "No answer", refused: true });
    expect(tooEarly.status).toBe(400);

    const rider = await prisma.rider.create({ data: { name: "Door Rider", phone: `+917${Date.now().toString().slice(-9)}`, email: "door.rider@test.local", vendorId: vendor.vendorId } });
    await api().patch(`/api/v1/vendor/orders/${early.body.data.id}/assign-rider`).set(vendor.auth).send({ riderId: rider.id }).expect(200);
    const out = await api().patch(`/api/v1/vendor/orders/${early.body.data.id}/status`).set(vendor.auth).send({ status: "OUT_FOR_DELIVERY" }).expect(200);
    expect(out.body.data.canMarkRefused).toBe(true);
    await api().patch(`/api/v1/vendor/orders/${early.body.data.id}/status`).set(vendor.auth).send({ status: "CANCELLED", note: "Would not take it", refused: true }).expect(200);

    expect((await prisma.order.findUniqueOrThrow({ where: { id: early.body.data.id } })).cancelCause).toBe("REFUSED");
    expect((await place(customer)).body.error.code).toBe("PREPAID_ONLY");
  });

  it("does not count a cancel the shop makes for its own reasons", async () => {
    const customer = await newCustomer();
    for (let i = 0; i < 3; i += 1) {
      const placed = await place(customer);
      await api().patch(`/api/v1/vendor/orders/${placed.body.data.id}/status`).set(vendor.auth).send({ status: "CANCELLED", note: "Out of stock" }).expect(200);
    }
    expect((await place(customer)).status).toBe(201);
  });
});

describe("shop blocks, reports and defaulters", () => {
  let customer: Customer;

  beforeAll(async () => {
    customer = await newCustomer();
    expect((await place(customer)).status).toBe(201);
  });

  it("lets a shop turn pay-later off for its own customer only", async () => {
    const stranger = await newCustomer();
    expect((await api().put(`/api/v1/vendor/customers/${stranger.user.id}/cod-block`).set(vendor.auth).send({ blocked: true, reason: "Unknown" })).status).toBe(404);
    expect((await api().put(`/api/v1/vendor/customers/${customer.user.id}/cod-block`).set(vendor.auth).send({ blocked: true })).status).toBe(400);

    const blocked = await api().put(`/api/v1/vendor/customers/${customer.user.id}/cod-block`).set(vendor.auth).send({ blocked: true, reason: "Fake address twice" }).expect(200);
    expect(blocked.body.data.payLater).toMatchObject({ reason: "SHOP" });
    expect((await place(customer)).body.error.code).toBe("PREPAID_ONLY");

    // Another shop still offers COD.
    const other = await createVendorSession();
    await listAtShop(other, variantId, { price: PRICE, mrp: 10_000, stock: 5 });
    const elsewhere = await api().post("/api/v1/orders").set(customer.auth).send({ paymentMethod: "COD", addressId: customer.addressId, items: [{ variantId, quantity: 1 }], branchId: other.branchId });
    expect(elsewhere.status).toBe(201);

    await api().put(`/api/v1/vendor/customers/${customer.user.id}/cod-block`).set(vendor.auth).send({ blocked: false }).expect(200);
    expect((await place(customer)).status).toBe(201);
    expect(await prisma.auditLog.count({ where: { entityId: customer.user.id, action: { in: ["customer.cod_block", "customer.cod_unblock"] } } })).toBe(2);
  });

  it("sends a report to the admin, who can mark the customer a defaulter", async () => {
    const report = await api().post(`/api/v1/vendor/customers/${customer.user.id}/report`).set(vendor.auth).send({ reason: "Refuses every COD order" }).expect(201);
    expect((await api().post(`/api/v1/vendor/customers/${customer.user.id}/report`).set(vendor.auth).send({ reason: "Again" })).status).toBe(409);

    const open = await api().get("/api/v1/admin/customer-reports?status=OPEN").set(admin.auth).expect(200);
    expect(open.body.data.map((row: { id: string }) => row.id)).toContain(report.body.data.id);

    await api().patch(`/api/v1/admin/customer-reports/${report.body.data.id}`).set(admin.auth).send({ resolution: "Checked the history, many refusals", markDefaulter: true }).expect(200);
    const detail = await api().get(`/api/v1/admin/customers/${customer.user.id}`).set(admin.auth).expect(200);
    expect(detail.body.data.risk).toMatchObject({ level: "DEFAULTER", isDefaulter: true, payLater: { reason: "DEFAULTER" } });
    const list = await api().get("/api/v1/admin/customers?risk=defaulter").set(admin.auth).expect(200);
    expect(list.body.data.map((row: { id: string }) => row.id)).toContain(customer.user.id);

    // Prepaid only, not blocked: the account and UPI-first orders still work.
    expect((await place(customer)).body.error.code).toBe("PREPAID_ONLY");
    expect((await place(customer, "UPI_TO_SHOP")).status).toBe(201);

    await api().patch(`/api/v1/admin/customers/${customer.user.id}/defaulter`).set(admin.auth).send({ isDefaulter: false }).expect(200);
    expect((await place(customer)).status).toBe(201);
  });
});

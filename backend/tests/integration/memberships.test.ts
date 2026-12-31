import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../../src/shared/utils/password.js";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { expireMemberships } from "../../src/modules/memberships/memberships.service.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_PASSWORD, unique } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type VendorSession = Awaited<ReturnType<typeof createVendorSession>>;

let admin: Session;
let vendor: VendorSession;
let staffAuth: Record<string, string>;
let listingId: string;
let variantId: string;
let planId: string;

const PRICE = 30_000;
const phone = `+9174${Date.now().toString().slice(-8)}`;
const sell = (auth: Record<string, string> = vendor.auth, body: object = {}) => api().post("/api/v1/vendor/memberships").set(auth).send({ planId, phone, name: "Sunita", mode: "CASH", branchId: vendor.branchId, ...body });
const bill = (payments: object[], extra: object = {}) =>
  api().post("/api/v1/vendor/counter-sales").set(vendor.auth).send({ branchId: vendor.branchId, items: [{ listingId, quantity: 1 }], customerPhone: phone, payments, ...extra });

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  vendor = await createVendorSession();
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Members ") });
  const product = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: unique("Ghee "), categoryId: category.body.data.id, variants: [{ sku: unique("GH-"), mrp: 35_000, price: PRICE }] });
  variantId = product.body.data.variants[0].id;
  listingId = await listAtShop(vendor, variantId, { price: PRICE, mrp: 35_000, stock: 100 });

  const email = `${unique("staff")}@test.local`;
  await prisma.user.create({ data: { name: "Counter Staff", email, role: "VENDOR", vendorId: vendor.vendorId, vendorRole: "STAFF", passwordHash: await hashPassword(TEST_PASSWORD) } });
  const login = await api().post("/api/v1/auth/login").send({ identifier: email, password: TEST_PASSWORD });
  staffAuth = { Authorization: `Bearer ${login.body.data.accessToken as string}` };
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("plans", () => {
  it("lets only the owner create a plan", async () => {
    const body = { name: "Gold", deposit: 1_000_000, bonus: 100_000 };
    expect((await api().post("/api/v1/vendor/membership-plans").set(staffAuth).send(body)).status).toBe(403);
    const plan = await api().post("/api/v1/vendor/membership-plans").set(vendor.auth).send(body).expect(201);
    expect(plan.body.data).toMatchObject({ deposit: 1_000_000, bonus: 100_000, durationDays: 365 });
    planId = plan.body.data.id;
  });
});

describe("a member at the counter", () => {
  let membershipId: string;

  it("joins with ₹10,000 in cash and gets ₹1,000 bonus for a year", async () => {
    const res = await sell(staffAuth).expect(201);
    membershipId = res.body.data.id;
    expect(res.body.data).toMatchObject({ status: "ACTIVE", depositBalance: 1_000_000, bonusBalance: 100_000, phone });
    expect(new Date(res.body.data.endsAt).getTime()).toBeGreaterThan(Date.now() + 364 * 86_400_000);
    expect(res.body.data.entries[0]).toMatchObject({ type: "JOIN", mode: "CASH", depositAfter: 1_000_000, bonusAfter: 100_000 });
    await flushNotifications();
    expect(await prisma.notificationLog.count({ where: { template: "membership_update", recipient: phone } })).toBe(1);
  });

  it("shows the balance and what the bill can take when the cashier enters the phone", async () => {
    const res = await api().get(`/api/v1/vendor/pos/customer?phone=${encodeURIComponent(phone)}&total=${PRICE}`).set(vendor.auth).expect(200);
    expect(res.body.data.membership).toMatchObject({ planName: "Gold", depositBalance: 1_000_000, bonusBalance: 100_000, available: PRICE });
  });

  it("pays a bill from the membership: bonus up to 10%, the rest from the deposit", async () => {
    const res = await bill([{ mode: "MEMBERSHIP", amount: PRICE }]).expect(201);
    const membership = await prisma.membership.findUniqueOrThrow({ where: { id: membershipId } });
    expect(membership).toMatchObject({ bonusBalance: 97_000, depositBalance: 973_000 });
    const entry = await prisma.membershipEntry.findFirstOrThrow({ where: { counterSaleId: res.body.data.id } });
    expect(entry).toMatchObject({ type: "SPEND", bonusDelta: -3_000, depositDelta: -27_000 });
  });

  it("splits with cash and refuses more than the membership can pay", async () => {
    await bill([{ mode: "MEMBERSHIP", amount: 10_000 }, { mode: "CASH", amount: 20_000 }]).expect(201);
    await prisma.membership.update({ where: { id: membershipId }, data: { depositBalance: 1_000 } });
    const tooMuch = await bill([{ mode: "MEMBERSHIP", amount: PRICE }]);
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.error.message).toContain("at most ₹40");
    await prisma.membership.update({ where: { id: membershipId }, data: { depositBalance: 963_000 } });
    const offline = await bill([{ mode: "MEMBERSHIP", amount: PRICE }], { offline: true, clientId: unique("off-"), series: "C1", number: "X", soldAt: new Date().toISOString() });
    expect(offline.status).toBe(422);
  });

  it("renews on top of the open membership", async () => {
    const res = await sell(vendor.auth, { mode: "UPI", reference: "UTR55" }).expect(201);
    expect(res.body.data.id).toBe(membershipId);
    expect(res.body.data.depositBalance).toBe(963_000 + 1_000_000);
    expect(new Date(res.body.data.endsAt).getTime()).toBeGreaterThan(Date.now() + 729 * 86_400_000);
  });

  it("counts the cash deposit in the shift", async () => {
    const shift = await api().post("/api/v1/vendor/pos/shifts/open").set(vendor.auth).send({ branchId: vendor.branchId, openingCash: 0 });
    expect(shift.status).toBeLessThan(300);
    await sell(vendor.auth, { phone: `+9173${Date.now().toString().slice(-8)}` }).expect(201);
    const live = await api().get(`/api/v1/vendor/pos/shifts/${shift.body.data.id}`).set(vendor.auth).expect(200);
    expect(live.body.data.live).toMatchObject({ membershipDeposits: 1_000_000, expectedCash: 1_000_000 });
  });

  it("needs the owner's PIN for staff to refund, then pays the deposit back and forfeits the bonus", async () => {
    const refund = { mode: "CASH", branchId: vendor.branchId };
    const noPin = await api().post(`/api/v1/vendor/memberships/${membershipId}/refund`).set(staffAuth).send(refund);
    expect(noPin.status).toBe(403);
    expect(noPin.body.error.code).toBe("PIN_REQUIRED");

    const done = await api().post(`/api/v1/vendor/memberships/${membershipId}/refund`).set(vendor.auth).send(refund).expect(200);
    expect(done.body.data).toMatchObject({ status: "CLOSED", depositBalance: 0, bonusBalance: 0 });
    expect(done.body.data.entries[0]).toMatchObject({ type: "REFUND", depositDelta: -1_963_000, mode: "CASH" });
    expect((await bill([{ mode: "MEMBERSHIP", amount: PRICE }])).status).toBe(400);
  });
});

describe("the end of a membership", () => {
  it("expires the bonus but keeps the deposit spendable", async () => {
    const other = `+9172${Date.now().toString().slice(-8)}`;
    const res = await sell(vendor.auth, { phone: other }).expect(201);
    await prisma.membership.update({ where: { id: res.body.data.id }, data: { endsAt: new Date(Date.now() - 1_000) } });
    expect(await expireMemberships()).toBeGreaterThanOrEqual(1);
    const expired = await prisma.membership.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(expired).toMatchObject({ status: "EXPIRED", bonusBalance: 0, depositBalance: 1_000_000 });
    const spend = await api().post("/api/v1/vendor/counter-sales").set(vendor.auth).send({ branchId: vendor.branchId, items: [{ listingId, quantity: 1 }], customerPhone: other, payments: [{ mode: "MEMBERSHIP", amount: PRICE }] });
    expect(spend.status).toBe(201);
  });

  it("shows the admin what every shop holds for its members", async () => {
    const res = await api().get(`/api/v1/admin/memberships?vendorId=${vendor.vendorId}`).set(admin.auth).expect(200);
    expect(res.body.meta.held.members).toBe(2);
    expect(res.body.meta.held.deposits).toBeGreaterThan(0);
    // The sale above adds the customer to the shop's list in the background.
    await flushNotifications();
    const list = await api().get("/api/v1/vendor/customers").set(vendor.auth).expect(200);
    expect(list.body.data.some((row: { member: boolean }) => row.member)).toBe(true);
  });
});

describe("a member ordering online", () => {
  let customer: Session;
  let customerPhone: string;
  const order = (body: object = {}) =>
    api().post("/api/v1/orders").set(customer.auth).send({ fulfilment: "PICKUP", paymentMethod: "PAY_AT_SHOP", items: [{ variantId, quantity: 1 }], branchId: vendor.branchId, useMembership: true, ...body });
  const balance = async () => prisma.membership.findFirstOrThrow({ where: { vendorId: vendor.vendorId, phone: customerPhone, status: { not: "CLOSED" } } });

  beforeAll(async () => {
    customer = await createUserSession();
    customerPhone = (await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } })).phone!;
    await sell(vendor.auth, { phone: customerPhone }).expect(201);
  });

  it("quotes what the membership pays and what is left", async () => {
    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send({ fulfilment: "PICKUP", items: [{ variantId, quantity: 1 }], branchId: vendor.branchId, useMembership: true }).expect(200);
    expect(quote.body.data.summary.payable).toBe(PRICE);
    expect(quote.body.data.membership).toMatchObject({ planName: "Gold", available: PRICE, used: PRICE, toPay: 0 });
    const without = await api().post("/api/v1/orders/quote").set(customer.auth).send({ fulfilment: "PICKUP", items: [{ variantId, quantity: 1 }], branchId: vendor.branchId }).expect(200);
    expect(without.body.data.membership).toMatchObject({ used: 0, toPay: PRICE });
  });

  it("pays the whole order from the membership and gives it back on cancel", async () => {
    const before = await balance();
    const placed = await order().expect(201);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: placed.body.data.id } });
    expect(saved).toMatchObject({ membershipUsed: PRICE, paymentStatus: "PAID", payable: PRICE });
    expect(await balance()).toMatchObject({ bonusBalance: before.bonusBalance - 3_000, depositBalance: before.depositBalance - 27_000 });

    await api().post(`/api/v1/orders/${saved.id}/cancel`).set(customer.auth).send({ reason: "Changed plans" }).expect(200);
    expect(await balance()).toMatchObject({ bonusBalance: before.bonusBalance, depositBalance: before.depositBalance });
    expect(await prisma.membershipEntry.count({ where: { orderId: saved.id, type: "RETURN" } })).toBe(1);
  });

  it("pays part of an order and leaves the rest to the chosen method", async () => {
    const membership = await balance();
    await prisma.membership.update({ where: { id: membership.id }, data: { depositBalance: 10_000, bonusBalance: 0 } });
    const placed = await order().expect(201);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: placed.body.data.id } });
    expect(saved).toMatchObject({ membershipUsed: 10_000, paymentStatus: "PENDING", paymentMethod: "PAY_AT_SHOP" });
    expect((await balance()).depositBalance).toBe(0);
  });

  it("lists the customer's memberships in the app", async () => {
    const res = await api().get("/api/v1/memberships").set(customer.auth).expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ plan: { name: "Gold" }, vendor: { id: vendor.vendorId } });
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { api, createUserSession, createVendorSession } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type VendorSession = Awaited<ReturnType<typeof createVendorSession>>;

let customer: Session;
let other: Session;
let vendor: VendorSession;
let planId: string;

const start = (auth = customer.auth, body: object = { planId }) => api().post("/api/v1/memberships/purchases").set(auth).send(body);

beforeAll(async () => {
  customer = await createUserSession();
  other = await createUserSession();
  vendor = await createVendorSession();
  await prisma.vendor.update({ where: { id: vendor.vendorId }, data: { counterUpi: "testshop@upi" } });
  const plan = await api().post("/api/v1/vendor/membership-plans").set(vendor.auth).send({ name: "Silver", deposit: 100_000, bonus: 5_000 }).expect(201);
  planId = plan.body.data.id;
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("buying a membership from the app", () => {
  let purchaseId: string;

  it("starts a purchase and shows what to pay and where", async () => {
    const res = await start().expect(201);
    purchaseId = res.body.data.id;
    expect(res.body.data).toMatchObject({ status: "PENDING", deposit: 100_000, bonus: 5_000, plan: { name: "Silver" }, vendor: { upi: "testshop@upi" } });
  });

  it("reopens the same purchase instead of making a second one", async () => {
    const again = await start().expect(201);
    expect(again.body.data.id).toBe(purchaseId);
    expect(await prisma.membershipPurchase.count({ where: { userId: customer.user.id } })).toBe(1);
  });

  it("refuses a shop that has no UPI", async () => {
    const bare = await createVendorSession();
    const plan = await api().post("/api/v1/vendor/membership-plans").set(bare.auth).send({ name: "Gold", deposit: 100_000, bonus: 0 }).expect(201);
    expect((await start(customer.auth, { planId: plan.body.data.id })).status).toBe(400);
  });

  it("does not let another customer touch it", async () => {
    expect((await api().post(`/api/v1/memberships/purchases/${purchaseId}/claim`).set(other.auth).send({})).status).toBe(404);
    expect((await api().post(`/api/v1/memberships/purchases/${purchaseId}/cancel`).set(other.auth)).status).toBe(404);
  });

  it("tells the shop once the customer says they paid", async () => {
    const res = await api().post(`/api/v1/memberships/purchases/${purchaseId}/claim`).set(customer.auth).send({ reference: "UPI123456" }).expect(200);
    expect(res.body.data).toMatchObject({ status: "CLAIMED", reference: "UPI123456" });
    await flushNotifications();
    expect(await prisma.notificationLog.count({ where: { template: "membership_upi_claimed" } })).toBeGreaterThan(0);
    const queue = await api().get("/api/v1/vendor/membership-purchases").set(vendor.auth).expect(200);
    expect(queue.body.data).toHaveLength(1);
    expect(queue.body.data[0]).toMatchObject({ id: purchaseId, status: "CLAIMED", phone: expect.any(String) });
  });

  it("keeps a paid-claimed purchase from being switched to another plan", async () => {
    expect((await start()).status).toBe(409);
  });

  it("sells the plan on confirm: deposit and bonus land on the customer's phone", async () => {
    const res = await api().post(`/api/v1/vendor/membership-purchases/${purchaseId}/confirm`).set(vendor.auth).send({}).expect(200);
    expect(res.body.data).toMatchObject({ status: "ACTIVE", depositBalance: 100_000, bonusBalance: 5_000 });
    expect(res.body.data.entries[0]).toMatchObject({ type: "JOIN", mode: "UPI", reference: "UPI123456" });
    const purchase = await prisma.membershipPurchase.findUniqueOrThrow({ where: { id: purchaseId } });
    expect(purchase).toMatchObject({ status: "CONFIRMED", membershipId: res.body.data.id });
    const mine = await api().get("/api/v1/memberships").set(customer.auth).expect(200);
    expect(mine.body.data).toHaveLength(1);
  });

  it("cannot be confirmed twice", async () => {
    expect((await api().post(`/api/v1/vendor/membership-purchases/${purchaseId}/confirm`).set(vendor.auth).send({})).status).toBe(409);
    expect(await prisma.membership.count({ where: { vendorId: vendor.vendorId } })).toBe(1);
  });
});

describe("a purchase the shop does not accept", () => {
  it("is rejected with a reason, and the customer is told", async () => {
    const buyer = await createUserSession();
    const started = await start(buyer.auth).expect(201);
    await api().post(`/api/v1/memberships/purchases/${started.body.data.id}/claim`).set(buyer.auth).send({}).expect(200);
    const res = await api().post(`/api/v1/vendor/membership-purchases/${started.body.data.id}/reject`).set(vendor.auth).send({ reason: "Money not received" }).expect(200);
    expect(res.body.data).toMatchObject({ status: "REJECTED", rejectReason: "Money not received" });
    await flushNotifications();
    expect(await prisma.notification.count({ where: { userId: buyer.user.id, title: "Membership not confirmed" } })).toBe(1);
    expect(await prisma.membership.count({ where: { vendorId: vendor.vendorId } })).toBe(1);
  });

  it("can be cancelled by the customer before the shop acts", async () => {
    const buyer = await createUserSession();
    const started = await start(buyer.auth).expect(201);
    const res = await api().post(`/api/v1/memberships/purchases/${started.body.data.id}/cancel`).set(buyer.auth).expect(200);
    expect(res.body.data.status).toBe("CANCELLED");
  });

  it("is refused when the plan changed after the customer saw it", async () => {
    const buyer = await createUserSession();
    const started = await start(buyer.auth).expect(201);
    await prisma.membershipPlan.update({ where: { id: planId }, data: { bonus: 9_000 } });
    expect((await api().post(`/api/v1/vendor/membership-purchases/${started.body.data.id}/confirm`).set(vendor.auth).send({})).status).toBe(409);
    expect((await prisma.membershipPurchase.findUniqueOrThrow({ where: { id: started.body.data.id } })).status).toBe("PENDING");
  });
});

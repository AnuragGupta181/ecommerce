import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { PLATFORM, rebuildAllCustomerStats, rebuildScope } from "../../src/modules/customers/customer-tags.service.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_POINT, unique } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type VendorSession = Awaited<ReturnType<typeof createVendorSession>>;

let admin: Session;
let vendor: VendorSession;
let variantId: string;
let listingId: string;

const PRICE = 5_000;
const DAY = 86_400_000;
const statOf = (scope: string, key: string) => prisma.customerStat.findUnique({ where: { scope_key: { scope, key } } });
const bill = (customerPhone?: string) =>
  api().post("/api/v1/vendor/counter-sales").set(vendor.auth).send({ branchId: vendor.branchId, items: [{ listingId, quantity: 1 }], ...(customerPhone ? { customerPhone, customerName: "Walk In" } : {}) });

/** Counter bills on the given days ago, as if sold then. */
async function billOn(phone: string, daysAgo: number[]) {
  for (const days of daysAgo) {
    const res = await bill(phone);
    expect(res.status).toBe(201);
    await prisma.counterSale.update({ where: { id: res.body.data.id }, data: { createdAt: new Date(Date.now() - days * DAY) } });
  }
}

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  vendor = await createVendorSession();
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Tags ") });
  const product = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: unique("Bread "), categoryId: category.body.data.id, variants: [{ sku: unique("BR-"), mrp: 6_000, price: PRICE }] });
  variantId = product.body.data.variants[0].id;
  listingId = await listAtShop(vendor, variantId, { price: PRICE, mrp: 6_000, stock: 500 });
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("tags from the counter", () => {
  const walkIn = `+9177${Date.now().toString().slice(-8)}`;

  it("shows a first-time walk-in as New at the counter right after the bill", async () => {
    expect((await api().get(`/api/v1/vendor/pos/customer?phone=${encodeURIComponent(walkIn)}&total=5000`).set(vendor.auth).expect(200)).body.data.tags).toBeNull();
    await bill(walkIn).expect(201);
    await flushNotifications();
    const lookup = await api().get(`/api/v1/vendor/pos/customer?phone=${encodeURIComponent(walkIn)}&total=5000`).set(vendor.auth).expect(200);
    expect(lookup.body.data.tags).toMatchObject({ activity: "NEW", visits90: 1 });
    expect(await statOf(PLATFORM, walkIn)).toMatchObject({ activity: "NEW", userId: null, name: "Walk In" });
  });

  it("tags a regular Daily, a lapsed one Lost, and the top spender VIP after the nightly rebuild", async () => {
    const daily = `+9176${Date.now().toString().slice(-8)}`;
    const lost = `+9175${Date.now().toString().slice(-8)}`;
    await billOn(daily, [...Array.from({ length: 21 }, (_, i) => i + 1), 100]);
    await billOn(lost, [70, 75, 120]);
    await flushNotifications();
    await rebuildScope(vendor.vendorId);

    expect(await statOf(vendor.vendorId, daily)).toMatchObject({ activity: "DAILY", days30: 21, vip: true });
    expect(await statOf(vendor.vendorId, lost)).toMatchObject({ activity: "LOST", vip: false });
    expect(await statOf(vendor.vendorId, walkIn)).toMatchObject({ activity: "NEW" });

    const list = await api().get("/api/v1/vendor/customers?activity=DAILY").set(vendor.auth).expect(200);
    expect(list.body.data.map((row: { phone: string }) => row.phone)).toEqual([daily]);
    expect(list.body.meta.counts).toMatchObject({ DAILY: 1, LOST: 1, NEW: 1 });
    const vips = await api().get("/api/v1/vendor/customers?vip=true").set(vendor.auth).expect(200);
    expect(vips.body.data.map((row: { phone: string }) => row.phone)).toEqual([daily]);
  });
});

describe("tags for an account", () => {
  it("merges counter bills from before sign-up into the account and shows them on orders and in the admin", async () => {
    const customer = await createUserSession();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } });
    // Bought at the counter before the phone had an account, then the account was made.
    const sale = await bill(user.phone!);
    await prisma.counterSale.update({ where: { id: sale.body.data.id }, data: { customerUserId: null, createdAt: new Date(Date.now() - 50 * DAY) } });

    const address = await api()
      .post("/api/v1/addresses")
      .set(customer.auth)
      .send({ name: "Asha", phone: "9876511111", line1: "2 Janpath", city: "Delhi", state: "Delhi", pincode: "110001", ...TEST_POINT });
    const placed = await api().post("/api/v1/orders").set(customer.auth).send({ paymentMethod: "COD", addressId: address.body.data.id, items: [{ variantId, quantity: 1 }], branchId: vendor.branchId });
    expect(placed.status).toBe(201);
    await flushNotifications();

    const stat = await statOf(vendor.vendorId, customer.user.id);
    expect(stat).toMatchObject({ userId: customer.user.id, activity: "OCCASIONAL", visits90: 2 });
    expect(stat!.firstAt.getTime()).toBeLessThan(Date.now() - 49 * DAY);
    expect(await statOf(vendor.vendorId, user.phone!)).toBeNull();

    const order = await api().get(`/api/v1/vendor/orders/${placed.body.data.id}`).set(vendor.auth).expect(200);
    expect(order.body.data.customerTags).toMatchObject({ activity: "OCCASIONAL" });

    await rebuildAllCustomerStats();
    const rows = await api().get(`/api/v1/admin/customers?activity=OCCASIONAL&q=${encodeURIComponent(user.email)}`).set(admin.auth).expect(200);
    expect(rows.body.data[0]).toMatchObject({ id: customer.user.id, tags: { activity: "OCCASIONAL" } });
    const detail = await api().get(`/api/v1/admin/customers/${customer.user.id}`).set(admin.auth).expect(200);
    expect(detail.body.data.tags).toMatchObject({ activity: "OCCASIONAL" });
  });

  it("drops a cancelled order from the customer's purchases", async () => {
    const customer = await createUserSession();
    const address = await api()
      .post("/api/v1/addresses")
      .set(customer.auth)
      .send({ name: "Mohan", phone: "9876522222", line1: "3 Janpath", city: "Delhi", state: "Delhi", pincode: "110001", ...TEST_POINT });
    const placed = await api().post("/api/v1/orders").set(customer.auth).send({ paymentMethod: "COD", addressId: address.body.data.id, items: [{ variantId, quantity: 1 }], branchId: vendor.branchId });
    await flushNotifications();
    expect(await statOf(vendor.vendorId, customer.user.id)).toMatchObject({ activity: "NEW" });
    await api().post(`/api/v1/orders/${placed.body.data.id}/cancel`).set(customer.auth).send({ reason: "Not needed" }).expect(200);
    await flushNotifications();
    await rebuildScope(vendor.vendorId);
    expect(await statOf(vendor.vendorId, customer.user.id)).toBeNull();
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { addDays, todayIST } from "../../src/modules/pricing/subscription.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_POINT, unique } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type VendorSession = Awaited<ReturnType<typeof createVendorSession>>;
type BatchRow = { id: string; qtyLeft: number; status: string; costPrice?: number | null; note: string | null };

let admin: Session;
let customer: Session;
let vendor: VendorSession;
let otherVendor: VendorSession;
let variantId: string;
let listingId: string;
let addressId: string;
/** The 10 units the listing opened with. */
let openingId: string;
/** 5 units that expire first, so they sell first. */
let soonId: string;
/** 20 new units received on hold. */
let heldId: string;

const today = todayIST();
const PRICE = 3_000;

const batchesUrl = () => `/api/v1/vendor/listings/${listingId}/batches`;
const receive = (body: object, session: VendorSession = vendor) => api().post(`/api/v1/vendor/listings/${listingId}/batches`).set(session.auth).send(body);
const batchOf = (id: string) => prisma.stockBatch.findUniqueOrThrow({ where: { id } });
const stockOf = async () => (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: listingId } })).stock;

/** The rule every write must keep: listing stock is exactly what its ACTIVE batches hold. */
async function expectStockMatchesBatches() {
  const active = await prisma.stockBatch.aggregate({ where: { branchStockId: listingId, status: "ACTIVE" }, _sum: { qtyLeft: true } });
  expect(await stockOf()).toBe(active._sum.qtyLeft ?? 0);
}

const placeOrder = (quantity: number) =>
  api().post("/api/v1/orders").set(customer.auth).send({ addressId, paymentMethod: "COD", items: [{ variantId, quantity }] });

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  customer = await createUserSession();
  vendor = await createVendorSession();
  otherVendor = await createVendorSession();

  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Snacks ") });
  const product = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: unique("Namkeen "), categoryId: category.body.data.id, variants: [{ sku: unique("NMK-"), mrp: 3_500, price: PRICE, stock: 0 }] });
  variantId = product.body.data.variants[0].id;
  listingId = await listAtShop(vendor, variantId, { price: PRICE, mrp: 3_500, stock: 10, costPrice: 2_000 });

  const address = await api()
    .post("/api/v1/addresses")
    .set(customer.auth)
    .send({ name: "Ravi", phone: "9876543210", line1: "4 Sadar Bazar", city: "Delhi", state: "Delhi", pincode: "110001", ...TEST_POINT });
  addressId = address.body.data.id;
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("receiving batches", () => {
  it("turns opening stock into a batch at the listing's cost", async () => {
    const res = await api().get(batchesUrl()).set(vendor.auth).expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ qtyLeft: 10, status: "ACTIVE", costPrice: 2_000, expiryDate: null });
    openingId = res.body.data[0].id;
  });

  it("puts a received batch on sale with its own cost and dates", async () => {
    const res = await receive({ quantity: 5, batchNo: "B-101", mfgDate: addDays(today, -60), expiryDate: addDays(today, 30), costPrice: 2_200, mrp: 3_500, supplier: "Agarwal Traders" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ stock: 15, batch: { batchNo: "B-101", qtyLeft: 5, status: "ACTIVE", costPrice: 2_200, expiryDate: addDays(today, 30) } });
    soonId = res.body.data.batch.id;
    await expectStockMatchesBatches();
  });

  it("counts a held batch in inventory without putting it on sale", async () => {
    const res = await receive({ quantity: 20, batchNo: "B-102", expiryDate: addDays(today, 90), costPrice: 2_400, hold: true });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ stock: 15, batch: { qtyLeft: 20, status: "ON_HOLD" } });
    heldId = res.body.data.batch.id;
    await expectStockMatchesBatches();

    const list = await api().get(batchesUrl()).set(vendor.auth).expect(200);
    // Sell order: soonest expiry, then the undated opening stock, then the held batch.
    expect(list.body.data.map((row: BatchRow) => row.id)).toEqual([soonId, openingId, heldId]);
  });

  it("rejects bad batches", async () => {
    expect((await receive({ quantity: 1, expiryDate: addDays(today, -1) })).status).toBe(400);
    expect((await receive({ quantity: 1, mfgDate: addDays(today, 10), expiryDate: addDays(today, 5) })).status).toBe(422);
    // Selling ₹30 goods with a ₹25 MRP would be illegal.
    expect((await receive({ quantity: 1, mrp: 2_500 })).status).toBe(400);
    expect((await receive({ quantity: 1 }, otherVendor)).status).toBe(404);
    expect(await stockOf()).toBe(15);
  });
});

describe("selling from batches", () => {
  let orderId: string;

  it("takes a sale from the first-expiring batch and splits it when that runs out", async () => {
    const placed = await placeOrder(7);
    expect(placed.status).toBe(201);
    orderId = placed.body.data.id;

    expect((await batchOf(soonId)).qtyLeft).toBe(0);
    expect((await batchOf(openingId)).qtyLeft).toBe(8);
    expect((await batchOf(heldId)).qtyLeft).toBe(20);
    expect(await stockOf()).toBe(8);
    await expectStockMatchesBatches();

    const moves = await prisma.branchStockMovement.findMany({ where: { orderId }, orderBy: { stockAfter: "desc" } });
    expect(moves.map((move) => [move.batchId, move.batchDelta, move.quantity, move.stockAfter])).toEqual([
      [soonId, -5, -5, 10],
      [openingId, -2, -2, 8],
    ]);
  });

  it("never sells held stock", async () => {
    const tooMany = await placeOrder(9);
    expect(tooMany.status).toBe(409);
    expect(await stockOf()).toBe(8);
  });

  it("puts cancelled units back into the batches they came from", async () => {
    await api().post(`/api/v1/orders/${orderId}/cancel`).set(customer.auth).send({ reason: "Ordered twice" }).expect(200);
    expect((await batchOf(soonId)).qtyLeft).toBe(5);
    expect((await batchOf(openingId)).qtyLeft).toBe(10);
    expect(await stockOf()).toBe(15);
    await expectStockMatchesBatches();
  });

  it("counts a return into a held batch without putting it back on sale", async () => {
    const placed = await placeOrder(2);
    expect(placed.status).toBe(201);
    await api().post(`/api/v1/vendor/listings/${listingId}/batches/${soonId}/hold`).set(vendor.auth).expect(200);
    expect(await stockOf()).toBe(10);

    await api().post(`/api/v1/orders/${placed.body.data.id}/cancel`).set(customer.auth).send({ reason: "Late" }).expect(200);
    expect((await batchOf(soonId)).qtyLeft).toBe(5);
    expect(await stockOf()).toBe(10);
    await expectStockMatchesBatches();
  });
});

describe("hold and release", () => {
  const action = (batchId: string, verb: "hold" | "release", session: VendorSession = vendor) =>
    api().post(`/api/v1/vendor/listings/${listingId}/batches/${batchId}/${verb}`).set(session.auth);

  it("releases held batches onto sale and logs both moves", async () => {
    const soon = await action(soonId, "release");
    expect(soon.status).toBe(200);
    expect(soon.body.data).toMatchObject({ stock: 15, batch: { status: "ACTIVE" } });

    const held = await action(heldId, "release");
    expect(held.body.data.stock).toBe(35);
    await expectStockMatchesBatches();

    const moves = await prisma.branchStockMovement.findMany({ where: { batchId: heldId }, orderBy: { createdAt: "asc" } });
    expect(moves.map((move) => [move.type, move.quantity, move.batchDelta])).toEqual([
      ["IN", 0, 20],
      ["RELEASE", 20, 0],
    ]);
    const audits = await prisma.auditLog.findMany({ where: { entityId: heldId }, orderBy: { createdAt: "asc" } });
    expect(audits.map((row) => row.action)).toEqual(["stock.batch.receive", "stock.batch.release"]);
  });

  it("refuses moves that make no sense and other shops' batches", async () => {
    expect((await action(heldId, "release")).status).toBe(400);
    expect((await action(heldId, "hold", otherVendor)).status).toBe(404);
    expect((await action("missing", "hold")).status).toBe(404);
  });
});

describe("manual adjustments", () => {
  it("files a restock as a new batch and takes damage first-expiry-first", async () => {
    const adjust = (body: object) => api().post(`/api/v1/vendor/listings/${listingId}/adjust`).set(vendor.auth).send(body);
    expect((await adjust({ mode: "IN", quantity: 4, reason: "Found in store room" })).body.data.stock).toBe(39);
    expect((await adjust({ mode: "OUT", quantity: 3, reason: "Packets torn" })).body.data.stock).toBe(36);
    expect((await batchOf(soonId)).qtyLeft).toBe(2);
    await expectStockMatchesBatches();

    const list = await api().get(`${batchesUrl()}?include=all`).set(vendor.auth).expect(200);
    const restock = list.body.data.find((row: BatchRow) => row.note === "Found in store room");
    expect(restock).toMatchObject({ qtyLeft: 4, status: "ACTIVE", costPrice: 2_000 });
  });

  it("shows the admin every batch but never the cost", async () => {
    const res = await api().get(`/api/v1/admin/inventory/listings/${listingId}/batches`).set(admin.auth).expect(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(4);
    expect(res.body.data.every((row: BatchRow) => row.costPrice === undefined)).toBe(true);
    expect((await api().post(batchesUrl()).set(admin.auth).send({ quantity: 1 })).status).toBe(403);
  });
});

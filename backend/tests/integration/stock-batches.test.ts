import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { addDays, todayIST } from "../../src/modules/pricing/subscription.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { expireBatches } from "../../src/modules/branch-stock/branch-stock.service.js";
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

describe("cost and price per batch", () => {
  let costListingId: string;
  let costVariantId: string;
  let oldBatchId: string;
  let newBatchId: string;

  beforeAll(async () => {
    const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Biscuits ") });
    const product = await api()
      .post("/api/v1/admin/products")
      .set(admin.auth)
      .send({ name: unique("Cream Biscuit "), categoryId: category.body.data.id, variants: [{ sku: unique("BIS-"), mrp: 11_000, price: 10_000, stock: 0 }] });
    costVariantId = product.body.data.variants[0].id;
    costListingId = await listAtShop(vendor, costVariantId, { price: 10_000, mrp: 11_000, stock: 0 });
    const receiveInto = (body: object) => api().post(`/api/v1/vendor/listings/${costListingId}/batches`).set(vendor.auth).send(body).expect(201);
    oldBatchId = (await receiveInto({ quantity: 2, expiryDate: addDays(today, 10), costPrice: 7_000 })).body.data.batch.id;
    newBatchId = (await receiveInto({ quantity: 10, expiryDate: addDays(today, 60), costPrice: 7_500 })).body.data.batch.id;
  });

  it("records which batches filled an order line, at each batch's cost", async () => {
    const placed = await api()
      .post("/api/v1/orders")
      .set(customer.auth)
      .send({ addressId, paymentMethod: "COD", items: [{ variantId: costVariantId, quantity: 5 }] })
      .expect(201);
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: placed.body.data.id }, include: { batches: true } });
    // 2 × ₹70 from the old batch + 3 × ₹75 from the new one.
    expect(item.costTotal).toBe(2 * 7_000 + 3 * 7_500);
    expect(item.costPrice).toBe(7_300);
    expect(item.batches.map((row) => [row.batchId, row.quantity, row.unitPrice, row.costPrice]).sort()).toEqual(
      [
        [oldBatchId, 2, 10_000, 7_000],
        [newBatchId, 3, 10_000, 7_500],
      ].sort(),
    );

    const view = await api().get(`/api/v1/orders/${placed.body.data.id}`).set(customer.auth).expect(200);
    expect(view.body.data.items[0].costTotal).toBeUndefined();
    expect(view.body.data.items[0].costPrice).toBeUndefined();
  });

  it("costs a counter bill from the batch it took", async () => {
    const bill = await api()
      .post("/api/v1/vendor/counter-sales")
      .set(vendor.auth)
      .send({ branchId: vendor.branchId, items: [{ listingId: costListingId, quantity: 2 }] })
      .expect(201);
    const line = await prisma.counterSaleItem.findFirstOrThrow({ where: { saleId: bill.body.data.id } });
    expect(line).toMatchObject({ costTotal: 2 * 7_500, costPrice: 7_500 });
  });

  it("values stock at each batch's cost, held batches included", async () => {
    await api().post(`/api/v1/vendor/listings/${costListingId}/batches`).set(vendor.auth).send({ quantity: 4, costPrice: 8_000, hold: true }).expect(201);
    const before = await api().get(`/api/v1/vendor/listings/summary?branchId=${vendor.branchId}`).set(vendor.auth).expect(200);
    expect(before.body.data.heldUnits).toBeGreaterThanOrEqual(4);
    const without = await prisma.stockBatch.findMany({ where: { branchStock: { branchId: vendor.branchId }, status: { in: ["ACTIVE", "ON_HOLD"] } }, include: { branchStock: true } });
    expect(before.body.data.stockValue).toBe(without.reduce((sum, batch) => sum + batch.qtyLeft * (batch.costPrice ?? batch.branchStock.price), 0));
  });

  it("refuses an order whose total moved after the customer saw it", async () => {
    const body = { addressId, paymentMethod: "COD", items: [{ variantId: costVariantId, quantity: 1 }] };
    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send({ addressId, items: body.items }).expect(200);
    const payable: number = quote.body.data.summary.payable;

    const stale = await api().post("/api/v1/orders").set(customer.auth).send({ ...body, expectedPayable: payable + 100 });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toMatchObject({ code: "PRICE_CHANGED", details: { payable } });

    const fresh = await api().post("/api/v1/orders").set(customer.auth).send({ ...body, expectedPayable: payable });
    expect(fresh.status).toBe(201);
    expect(fresh.body.data.payable).toBe(payable);
  });
});

describe("batch offers", () => {
  let offerListingId: string;
  let offerVariantId: string;
  let clearanceId: string;
  const listingOf = () => prisma.branchVariantStock.findUniqueOrThrow({ where: { id: offerListingId } });
  const batchPath = (batchId = "") => `/api/v1/vendor/listings/${offerListingId}/batches${batchId ? `/${batchId}` : ""}`;

  beforeAll(async () => {
    const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Juice ") });
    const product = await api()
      .post("/api/v1/admin/products")
      .set(admin.auth)
      .send({ name: unique("Mango Juice "), categoryId: category.body.data.id, variants: [{ sku: unique("JUI-"), mrp: 11_000, price: 10_000, stock: 0 }] });
    offerVariantId = product.body.data.variants[0].id;
    offerListingId = await listAtShop(vendor, offerVariantId, { price: 10_000, mrp: 11_000, stock: 0 });
    clearanceId = (await api().post(batchPath()).set(vendor.auth).send({ quantity: 2, expiryDate: addDays(today, 5), costPrice: 6_000 }).expect(201)).body.data.batch.id;
    await api().post(batchPath()).set(vendor.auth).send({ quantity: 10, expiryDate: addDays(today, 60), costPrice: 7_000 }).expect(201);
  });

  it("puts an offer on the old batch only and shows it to customers", async () => {
    const res = await api().patch(batchPath(clearanceId)).set(vendor.auth).send({ salePrice: 8_000 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ salePrice: 8_000, qtyLeft: 2 });
    expect(await listingOf()).toMatchObject({ offerPrice: 8_000, offerMrp: 11_000, offerQty: 2 });

    const offers = await api().get(`/api/v1/offers?variantId=${offerVariantId}`).expect(200);
    const offer = offers.body.data.find((row: { listingId: string }) => row.listingId === offerListingId);
    expect(offer).toMatchObject({ price: 8_000, mrp: 11_000, limitedOffer: { quantity: 2, regularPrice: 10_000 } });
  });

  it("refuses an offer above the batch MRP", async () => {
    expect((await api().patch(batchPath(clearanceId)).set(vendor.auth).send({ salePrice: 12_000 })).status).toBe(400);
    expect((await api().patch(batchPath(clearanceId)).set(otherVendor.auth).send({ salePrice: 7_000 })).status).toBe(404);
  });

  it("quotes a line across the offer and the regular batch", async () => {
    const quote = await api()
      .post("/api/v1/orders/quote")
      .set(customer.auth)
      .send({ addressId, items: [{ variantId: offerVariantId, quantity: 5 }] })
      .expect(200);
    const line = quote.body.data.items[0];
    expect(line.tiers).toEqual([
      { quantity: 2, price: 8_000, mrp: 11_000 },
      { quantity: 3, price: 10_000, mrp: 11_000 },
    ]);
    expect(line.lineTotal).toBe(46_000);
    expect(quote.body.data.summary.itemsTotal).toBe(46_000);
  });

  it("bills each price as its own order line and ends the offer when the batch runs out", async () => {
    const body = { addressId, paymentMethod: "COD", items: [{ variantId: offerVariantId, quantity: 5 }] };
    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send({ addressId, items: body.items }).expect(200);
    const placed = await api().post("/api/v1/orders").set(customer.auth).send({ ...body, expectedPayable: quote.body.data.summary.payable }).expect(201);

    const items = await prisma.orderItem.findMany({ where: { orderId: placed.body.data.id }, include: { batches: true }, orderBy: { price: "asc" } });
    expect(items.map((item) => [item.quantity, item.price, item.lineTotal, item.costTotal])).toEqual([
      [2, 8_000, 16_000, 12_000],
      [3, 10_000, 30_000, 21_000],
    ]);
    expect(items[0]!.batches.map((row) => [row.batchId, row.unitPrice])).toEqual([[clearanceId, 8_000]]);
    expect(await listingOf()).toMatchObject({ offerPrice: null, offerQty: 0 });
  });

  it("keeps the listing price within the MRP of every batch on sale", async () => {
    await api().post(batchPath()).set(vendor.auth).send({ quantity: 3, batchNo: "OLD-MRP", mrp: 10_500 }).expect(201);
    const raise = await api().patch(`/api/v1/vendor/listings/${offerListingId}`).set(vendor.auth).send({ price: 10_800, mrp: 12_000 });
    expect(raise.status).toBe(400);
    expect(raise.body.error.message).toContain("OLD-MRP");
    expect((await listingOf()).price).toBe(10_000);

    // A batch MRP below the listing price is fine once that batch has its own offer.
    const lowMrp = await api().post(batchPath()).set(vendor.auth).send({ quantity: 1, mrp: 9_000, salePrice: 8_500 });
    expect(lowMrp.status).toBe(201);
    expect((await api().post(batchPath()).set(vendor.auth).send({ quantity: 1, mrp: 9_000 })).status).toBe(400);
  });
});

describe("expiry, write-off and recall", () => {
  let milkListingId: string;
  let milkVariantId: string;
  let shortId: string;
  let longId: string;
  const milkStock = async () => (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: milkListingId } })).stock;
  const milkBatches = (batchId = "") => `/api/v1/vendor/listings/${milkListingId}/batches${batchId ? `/${batchId}` : ""}`;

  beforeAll(async () => {
    const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Fresh ") });
    const product = await api()
      .post("/api/v1/admin/products")
      .set(admin.auth)
      .send({ name: unique("Curd "), categoryId: category.body.data.id, tracksExpiry: true, variants: [{ sku: unique("CRD-"), mrp: 5_000, price: 4_500, stock: 0 }] });
    expect(product.status).toBe(201);
    milkVariantId = product.body.data.variants[0].id;
    milkListingId = await listAtShop(vendor, milkVariantId, { price: 4_500, mrp: 5_000, stock: 0 });
  });

  it("demands an expiry date on every batch of a perishable product", async () => {
    expect((await api().post(milkBatches()).set(vendor.auth).send({ quantity: 3 })).status).toBe(400);
    const adjust = await api().post(`/api/v1/vendor/listings/${milkListingId}/adjust`).set(vendor.auth).send({ mode: "IN", quantity: 3, reason: "Restock" });
    expect(adjust.status).toBe(400);
    shortId = (await api().post(milkBatches()).set(vendor.auth).send({ quantity: 4, expiryDate: addDays(today, 1), costPrice: 3_000 }).expect(201)).body.data.batch.id;
    longId = (await api().post(milkBatches()).set(vendor.auth).send({ quantity: 6, expiryDate: addDays(today, 30), costPrice: 3_200 }).expect(201)).body.data.batch.id;
    expect(await milkStock()).toBe(10);
  });

  it("lists batches inside the shop's alert window, soonest first", async () => {
    const soon = await api().get("/api/v1/vendor/listings/expiring").set(vendor.auth).expect(200);
    const mine = soon.body.data.filter((row: { listingId: string }) => row.listingId === milkListingId);
    expect(mine.map((row: { id: string; daysLeft: number }) => [row.id, row.daysLeft])).toEqual([[shortId, 1]]);
    const wide = await api().get("/api/v1/vendor/listings/expiring?days=60").set(vendor.auth).expect(200);
    expect(wide.body.data.filter((row: { listingId: string }) => row.listingId === milkListingId)).toHaveLength(2);

    const adminView = await api().get(`/api/v1/admin/inventory/expiring?vendorId=${vendor.vendorId}`).set(admin.auth).expect(200);
    expect(adminView.body.data.length).toBeGreaterThan(0);
    expect(adminView.body.data.every((row: { costPrice?: number }) => row.costPrice === undefined)).toBe(true);
  });

  it("takes a batch off sale once its expiry day has passed, keeping the units counted", async () => {
    const expired = await expireBatches(addDays(today, 2));
    expect(expired.filter((row) => row.listingId === milkListingId)).toEqual([expect.objectContaining({ quantity: 4, vendorId: vendor.vendorId })]);
    expect((await batchOf(shortId)).status).toBe("EXPIRED");
    expect((await batchOf(shortId)).qtyLeft).toBe(4);
    expect(await milkStock()).toBe(6);
    // Running again is a no-op.
    expect((await expireBatches(addDays(today, 2))).filter((row) => row.listingId === milkListingId)).toEqual([]);
  });

  it("writes off expired and damaged units and reports the loss at cost", async () => {
    const all = await api().post(`${milkBatches(shortId)}/write-off`).set(vendor.auth).send({ reason: "Expired, thrown away" });
    expect(all.status).toBe(200);
    expect(all.body.data).toMatchObject({ stock: 6, loss: 4 * 3_000, batch: { qtyLeft: 0 } });

    const damaged = await api().post(`${milkBatches(longId)}/write-off`).set(vendor.auth).send({ quantity: 1, reason: "Packet burst" });
    expect(damaged.body.data).toMatchObject({ stock: 5, loss: 3_200 });
    expect((await api().post(`${milkBatches(longId)}/write-off`).set(vendor.auth).send({ quantity: 50, reason: "Too many" })).status).toBe(400);
    expect((await api().post(`${milkBatches(longId)}/write-off`).set(otherVendor.auth).send({ reason: "Not mine" })).status).toBe(404);

    const moves = await prisma.branchStockMovement.findMany({ where: { batchId: shortId }, orderBy: { createdAt: "asc" } });
    expect(moves.map((move) => [move.type, move.quantity, move.batchDelta])).toEqual([
      ["IN", 4, 4],
      ["EXPIRE", -4, 0],
      ["WRITE_OFF", 0, -4],
    ]);
  });

  it("recalls a batch, stops its sale and names the orders that got it", async () => {
    const placed = await api().post("/api/v1/orders").set(customer.auth).send({ addressId, paymentMethod: "COD", items: [{ variantId: milkVariantId, quantity: 2 }] }).expect(201);
    const recall = await api().post(`${milkBatches(longId)}/recall`).set(vendor.auth).send({ reason: "Supplier reported contamination" });
    expect(recall.status).toBe(200);
    expect(recall.body.data).toMatchObject({ stock: 0, batch: { status: "RECALLED", qtyLeft: 3 } });
    expect(recall.body.data.orders).toEqual([expect.objectContaining({ orderId: placed.body.data.id, quantity: 2 })]);
    expect((await placeOrderFor(milkVariantId, 1)).status).toBe(409);
    expect((await api().post(`${milkBatches(longId)}/recall`).set(vendor.auth).send({ reason: "Supplier reported contamination" })).status).toBe(400);
    expect((await api().post(`${milkBatches(longId)}/release`).set(vendor.auth)).status).toBe(400);
  });
});

const placeOrderFor = (id: string, quantity: number) => api().post("/api/v1/orders").set(customer.auth).send({ addressId, paymentMethod: "COD", items: [{ variantId: id, quantity }] });


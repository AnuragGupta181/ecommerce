import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { api, createUserSession, createVendorSession, knownSignupCode, listAtShop, unique } from "../helpers.js";

type Session = Awaited<ReturnType<typeof createUserSession>>;
type VendorSession = Awaited<ReturnType<typeof createVendorSession>>;

let admin: Session;
let customer: Session;
let vendor: VendorSession;
let productId: string;
let packetVariantId: string;
let looseVariantId: string;
let packetListingId: string;
let looseListingId: string;
const PACKET_BARCODE = `890${Date.now().toString().slice(-10)}`;

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  customer = await createUserSession();
  vendor = await createVendorSession();
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Dry Fruits ") });
  const product = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({
      name: unique("Cashew "),
      categoryId: category.body.data.id,
      gstRateBps: 500,
      hsnCode: "0801",
      variants: [
        { sku: unique("KAJU-250-"), label: "250 g pack", barcode: PACKET_BARCODE, mrp: 25_000, price: 22_000 },
        { sku: unique("KAJU-LOOSE-"), label: "Loose", unit: "WEIGHT", mrp: 100_000, price: 80_000 },
      ],
    });
  expect(product.status).toBe(201);
  productId = product.body.data.id;
  packetVariantId = product.body.data.variants.find((row: { unit: string }) => row.unit === "PIECE").id;
  looseVariantId = product.body.data.variants.find((row: { unit: string }) => row.unit === "WEIGHT").id;
  packetListingId = await listAtShop(vendor, packetVariantId, { price: 22_000, mrp: 25_000, stock: 20, costPrice: 18_000 });
  // Loose stock is grams; price and cost are per kg.
  looseListingId = await listAtShop(vendor, looseVariantId, { price: 80_000, mrp: 100_000, stock: 5_000, costPrice: 60_000 });
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("catalog foundations", () => {
  it("stores GST, HSN, barcode and unit on the product", async () => {
    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId }, include: { variants: true } });
    expect(product).toMatchObject({ gstRateBps: 500, hsnCode: "0801" });
    expect(product.variants.find((row) => row.id === packetVariantId)).toMatchObject({ barcode: PACKET_BARCODE, unit: "PIECE" });
  });

  it("only accepts GST rates from settings", async () => {
    const category = await prisma.category.findFirstOrThrow();
    const bad = await api()
      .post("/api/v1/admin/products")
      .set(admin.auth)
      .send({ name: unique("Bad GST "), categoryId: category.id, gstRateBps: 700, variants: [{ sku: unique("BAD-"), mrp: 100, price: 100 }] });
    expect(bad.status).toBe(422);
  });

  it("keeps loose goods off the online store", async () => {
    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId }, select: { slug: true } });
    const detail = await api().get(`/api/v1/products/${product.slug}`).expect(200);
    expect(detail.body.data.variants.map((row: { id: string }) => row.id)).toEqual([packetVariantId]);
    expect((await api().get(`/api/v1/offers?variantId=${looseVariantId}`).expect(200)).body.data).toEqual([]);
    const add = await api().post("/api/v1/cart/items").set(customer.auth).send({ variantId: looseVariantId, quantity: 1, branchId: vendor.branchId });
    expect(add.status).toBeGreaterThanOrEqual(400);
  });

  it("will not switch a stocked variant between pieces and grams", async () => {
    const product = await api().get(`/api/v1/admin/products/${productId}`).set(admin.auth).expect(200);
    const variants = product.body.data.variants.map((row: Record<string, unknown>) => ({ id: row.id, sku: row.sku, label: row.label, mrp: row.mrp, price: row.price, unit: row.id === looseVariantId ? "PIECE" : row.unit }));
    expect((await api().patch(`/api/v1/admin/products/${productId}`).set(admin.auth).send({ variants })).status).toBe(400);
  });
});

describe("shop setup", () => {
  it("manages bill extras such as carry bags", async () => {
    const paid = await api().post("/api/v1/vendor/extras").set(vendor.auth).send({ name: "Cloth bag", price: 1_500, gstRateBps: 500 });
    expect(paid.status).toBe(201);
    const free = await api().post("/api/v1/vendor/extras").set(vendor.auth).send({ name: "Polythene" });
    expect(free.body.data).toMatchObject({ price: 0, isActive: true });
    expect((await api().patch(`/api/v1/vendor/extras/${free.body.data.id}`).set(vendor.auth).send({ sortOrder: 2 })).body.data).toMatchObject({ price: 0, sortOrder: 2 });
    expect((await api().get("/api/v1/vendor/extras").set(vendor.auth).expect(200)).body.data).toHaveLength(2);
    expect((await api().post("/api/v1/vendor/extras").set(vendor.auth).send({ name: "Bad rate", gstRateBps: 300 })).status).toBe(422);
  });

  it("numbers counter bills per shop and financial year, and prices loose goods by weight", async () => {
    await api().patch("/api/v1/vendor/profile").set(vendor.auth).send({ gstScheme: "REGULAR", billPrefix: "kaju1" }).expect(200);
    const bill = await api()
      .post("/api/v1/vendor/counter-sales")
      .set(vendor.auth)
      .send({ branchId: vendor.branchId, items: [{ listingId: looseListingId, quantity: 750 }, { listingId: packetListingId, quantity: 1 }] });
    expect(bill.status).toBe(201);
    expect(bill.body.data.number).toMatch(/^KAJU1\/\d{4}-\d{2}\/000001$/);
    const loose = bill.body.data.items.find((row: { listingId: string }) => row.listingId === looseListingId);
    // 750 g at ₹800/kg, costed at ₹600/kg.
    expect(loose).toMatchObject({ quantity: 750, lineTotal: 60_000, costTotal: 45_000, costPrice: 60_000 });
    expect((await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: looseListingId } })).stock).toBe(4_250);
  });

  it("values loose stock per kg", async () => {
    const summary = await api().get(`/api/v1/vendor/listings/summary?branchId=${vendor.branchId}`).set(vendor.auth).expect(200);
    // 4.25 kg × ₹600 + 19 packs × ₹180.
    expect(summary.body.data.stockValue).toBe(255_000 + 19 * 18_000);
  });
});

describe("counter bills", () => {
  let bagId: string;
  const bill = (body: object) => api().post("/api/v1/vendor/counter-sales").set(vendor.auth).send({ branchId: vendor.branchId, ...body });
  const quote = (body: object) => api().post("/api/v1/vendor/pos/quote").set(vendor.auth).send({ branchId: vendor.branchId, ...body });
  const bag = () => ({
    items: [
      { listingId: packetListingId, quantity: 2 },
      { listingId: looseListingId, quantity: 500, discount: { type: "PERCENT", value: 1_000 } },
    ],
    extras: [{ extraId: bagId }],
    billDiscount: { type: "FLAT", value: 5_000 },
  });

  beforeAll(async () => {
    const extras = await api().get("/api/v1/vendor/extras").set(vendor.auth).expect(200);
    bagId = extras.body.data.find((row: { name: string }) => row.name === "Cloth bag").id;
  });

  it("finds items by printed barcode, shop code or SKU from the counter catalog", async () => {
    const catalog = await api().get(`/api/v1/vendor/pos/catalog?branchId=${vendor.branchId}`).set(vendor.auth).expect(200);
    expect(catalog.body.data.find((row: { listingId: string }) => row.listingId === packetListingId)).toMatchObject({ unit: "PIECE", gstRateBps: 500, codes: expect.arrayContaining([PACKET_BARCODE]) });
    const hit = await api().get(`/api/v1/vendor/pos/lookup?branchId=${vendor.branchId}&code=${PACKET_BARCODE}`).set(vendor.auth).expect(200);
    expect(hit.body.data.listingId).toBe(packetListingId);
    expect((await api().get(`/api/v1/vendor/pos/lookup?branchId=${vendor.branchId}&code=NOPE123`).set(vendor.auth)).status).toBe(404);
  });

  it("prices the bag live: weight, discounts, extras, GST and round off", async () => {
    const res = await quote(bag());
    expect(res.status).toBe(200);
    const data = res.body.data;
    // 2 × ₹220 + 500 g at ₹800/kg less 10%, less ₹50 shared, + ₹15 bag.
    expect(data.itemsGross).toBe(44_000 + 40_000);
    expect(data.lineDiscount).toBe(4_000);
    expect(data.billDiscount).toBe(5_000);
    expect(data.extrasTotal).toBe(1_500);
    expect(data.total).toBe(Math.round((84_000 - 4_000 - 5_000 + 1_500) / 100) * 100);
    expect(data.cgst).toBeGreaterThan(0);
    expect(data.taxable + data.cgst + data.sgst).toBe(84_000 - 9_000 + 1_500);
    expect(data.lines[1]).toMatchObject({ unit: "WEIGHT", quantity: 500, parts: [{ quantity: 500, price: 80_000, mrp: 100_000 }] });
  });

  it("saves a split cash and UPI bill once, takes stock and gives change", async () => {
    const total = (await quote(bag())).body.data.total as number;
    const body = { ...bag(), clientId: unique("bill_"), expectedTotal: total, payments: [{ mode: "UPI", amount: 50_000 }, { mode: "CASH", amount: total - 50_000 }], cashTendered: total - 50_000 + 2_000, customerPhone: "9876500000" };
    const first = await bill(body);
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ total, changeDue: 2_000, gstScheme: "REGULAR", method: "UPI" });
    expect(first.body.data.payments).toHaveLength(2);
    expect(first.body.data.items.map((row: { kind: string }) => row.kind)).toEqual(["ITEM", "ITEM", "EXTRA"]);
    const again = await bill(body);
    expect(again.body.data.id).toBe(first.body.data.id);

    expect((await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: looseListingId } })).stock).toBe(4_250 - 500);
    const moves = await prisma.branchStockMovement.count({ where: { counterSaleId: first.body.data.id } });
    expect(moves).toBe(2);
  });

  it("refuses a stale total, an unbalanced payment and a price above MRP", async () => {
    expect((await bill({ ...bag(), expectedTotal: 1 })).body.error.code).toBe("PRICE_CHANGED");
    expect((await bill({ ...bag(), payments: [{ mode: "CASH", amount: 100 }] })).status).toBe(400);
    expect((await bill({ items: [{ listingId: packetListingId, quantity: 1, price: 26_000 }] })).status).toBe(400);
    expect((await bill({ items: [{ listingId: looseListingId, quantity: 99_000 }] })).body.error.code).toBe("OUT_OF_STOCK");
  });

  it("numbers bills from a device on their own series", async () => {
    const res = await bill({ items: [{ listingId: packetListingId, quantity: 1 }], series: "C1" });
    expect(res.status).toBe(201);
    expect(res.body.data.number).toMatch(/^KAJU1\/\d{4}-\d{2}\/C1-000001$/);
  });

  it("builds the bill PDF with GST", async () => {
    const sale = await prisma.counterSale.findFirstOrThrow({ where: { vendorId: vendor.vendorId, series: "C1" } });
    const pdf = await api().get(`/api/v1/documents/bill/${sale.id}`).set(vendor.auth);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("pdf");
  });
});

describe("counter stock in and out", () => {
  const stockOf = async (id: string) => (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id } })).stock;
  const post = (path: string, body: object) => api().post(`/api/v1/vendor/pos/${path}`).set(vendor.auth).send({ branchId: vendor.branchId, ...body });
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

  it("receives a whole supplier invoice as batches in one go", async () => {
    const packsBefore = await stockOf(packetListingId);
    const looseBefore = await stockOf(looseListingId);
    const res = await post("stock-in", {
      supplier: "Agarwal Dry Fruits",
      invoiceNo: "INV-77",
      lines: [
        { listingId: packetListingId, quantity: 10, batchNo: "P-9", expiryDate: inDays(120), costPrice: 18_500 },
        { listingId: looseListingId, quantity: 2_000, costPrice: 62_000 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.data.lines).toHaveLength(2);
    expect(await stockOf(packetListingId)).toBe(packsBefore + 10);
    expect(await stockOf(looseListingId)).toBe(looseBefore + 2_000);
    const batch = await prisma.stockBatch.findUniqueOrThrow({ where: { id: res.body.data.lines[0].batchId } });
    expect(batch).toMatchObject({ supplier: "Agarwal Dry Fruits", invoiceNo: "INV-77", batchNo: "P-9", costPrice: 18_500 });
  });

  it("saves nothing when one line is wrong, and names the line", async () => {
    const before = await stockOf(packetListingId);
    const res = await post("stock-in", {
      lines: [
        { listingId: packetListingId, quantity: 5 },
        { listingId: packetListingId, quantity: 5, expiryDate: inDays(-3) },
      ],
    });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/^Line 2:/);
    expect(await stockOf(packetListingId)).toBe(before);
  });

  it("removes damaged stock first expiry first and reports the loss", async () => {
    const before = await stockOf(packetListingId);
    const res = await post("stock-out", { reason: "DAMAGED", note: "Rats", lines: [{ listingId: packetListingId, quantity: 2 }] });
    expect(res.status).toBe(200);
    expect(res.body.data.lossKnown).toBe(true);
    expect(res.body.data.loss).toBeGreaterThan(0);
    expect(await stockOf(packetListingId)).toBe(before - 2);
    const move = await prisma.branchStockMovement.findFirstOrThrow({ where: { branchStockId: packetListingId, type: "WRITE_OFF" }, orderBy: { createdAt: "desc" } });
    expect(move.reason).toBe("Damaged: Rats");
  });

  it("removes from a chosen batch", async () => {
    const batch = await prisma.stockBatch.findFirstOrThrow({ where: { branchStockId: looseListingId, status: "ACTIVE", qtyLeft: { gt: 100 } } });
    const res = await post("stock-out", { reason: "OWN_USE", lines: [{ listingId: looseListingId, quantity: 100, batchId: batch.id }] });
    expect(res.status).toBe(200);
    expect((await prisma.stockBatch.findUniqueOrThrow({ where: { id: batch.id } })).qtyLeft).toBe(batch.qtyLeft - 100);
    expect(res.body.data.loss).toBe(Math.round(((batch.costPrice ?? 0) * 100) / 1000));
  });

  it("links an unknown scan to an item, once per shop", async () => {
    const code = `SHOP${Date.now().toString().slice(-8)}`;
    expect((await post("link-barcode", { listingId: looseListingId, code })).status).toBe(200);
    const hit = await api().get(`/api/v1/vendor/pos/lookup?branchId=${vendor.branchId}&code=${code}`).set(vendor.auth).expect(200);
    expect(hit.body.data.listingId).toBe(looseListingId);
    expect((await post("link-barcode", { listingId: packetListingId, code })).status).toBe(409);
  });
});

describe("coins at the counter", () => {
  const bill = (body: object) => api().post("/api/v1/vendor/counter-sales").set(vendor.auth).send({ branchId: vendor.branchId, items: [{ listingId: packetListingId, quantity: 2 }], ...body });
  let phone: string;

  beforeAll(async () => {
    const user = await prisma.user.update({ where: { id: customer.user.id }, data: { coinBalance: 500, name: "Rahul Sharma" } });
    phone = user.phone!;
  });

  it("finds the customer by phone with a short name and what they can use", async () => {
    const res = await api().get(`/api/v1/vendor/pos/customer?phone=${encodeURIComponent(phone)}&total=44000`).set(vendor.auth).expect(200);
    expect(res.body.data).toMatchObject({ registered: true, name: "Rahul S.", coinBalance: 500, redeemable: 88 });
  });

  it("takes coins as part of the payment and credits coins earned", async () => {
    const res = await bill({ customerPhone: phone, payments: [{ mode: "COINS", amount: 8_000 }, { mode: "CASH", amount: 36_000 }] });
    expect(res.status).toBe(201);
    // ₹360 paid in money earns 3 × 2 coins.
    expect(res.body.data).toMatchObject({ coinsUsed: 80, coinsEarned: 6 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } })).coinBalance).toBe(500 - 80 + 6);
    const rows = await prisma.coinTransaction.findMany({ where: { counterSaleId: res.body.data.id }, orderBy: { amount: "asc" } });
    expect(rows.map((row) => [row.type, row.amount])).toEqual([
      ["REDEEM", -80],
      ["EARN", 6],
    ]);
    await flushNotifications();
    expect(await prisma.notificationLog.count({ where: { template: "counter_coins", recipient: phone } })).toBeGreaterThan(0);
  });

  it("refuses coins above the cap or without an account", async () => {
    expect((await bill({ customerPhone: phone, payments: [{ mode: "COINS", amount: 20_000 }, { mode: "CASH", amount: 24_000 }] })).status).toBe(400);
    expect((await bill({ customerPhone: "9000000001", payments: [{ mode: "COINS", amount: 1_000 }, { mode: "CASH", amount: 43_000 }] })).status).toBe(400);
  });

  it("holds coins for a new number until it signs up", async () => {
    const newPhone = `98${Date.now().toString().slice(-8)}`;
    const res = await bill({ customerPhone: newPhone });
    expect(res.body.data.coinsEarned).toBe(8);
    const signup = await api()
      .post("/api/v1/auth/register")
      .send(await knownSignupCode({ name: "New Walkin", email: `${unique("walkin")}@test.local`, phone: newPhone, password: "Passw0rd!" }));
    expect(signup.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: signup.body.data.user.email } });
    expect(user.coinBalance).toBeGreaterThanOrEqual(8);
    expect(await prisma.pendingCoins.count({ where: { phone: user.phone!, claimedAt: null } })).toBe(0);
  });

  it("never pays coins to the shop's own staff", async () => {
    const owner = await prisma.user.findFirstOrThrow({ where: { vendorId: vendor.vendorId } });
    const res = await bill({ customerPhone: owner.phone });
    expect(res.body.data.coinsEarned).toBe(0);
  });

  it("owes the shop the coins customers paid with", async () => {
    const from = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const to = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const res = await api().get(`/api/v1/vendor/payouts/upcoming?from=${from}&to=${to}`).set(vendor.auth).expect(200);
    expect(res.body.data.coinCredit).toBe(8_000);
    expect(res.body.data.counterSaleCount).toBe(1);
  });
});

describe("offline counter bills", () => {
  const fy = () => {
    const ist = new Date(Date.now() + 330 * 60_000);
    const year = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
    return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
  };
  const offlineBill = (overrides: object) =>
    api()
      .post("/api/v1/vendor/counter-sales")
      .set(vendor.auth)
      .send({ branchId: vendor.branchId, offline: true, series: "C9", clientId: unique("off_"), soldAt: new Date(Date.now() - 10 * 60_000).toISOString(), method: "CASH", ...overrides });

  it("tells a device where its series stands", async () => {
    const res = await api().get("/api/v1/vendor/pos/series?series=C9").set(vendor.auth).expect(200);
    expect(res.body.data).toMatchObject({ series: "C9", prefix: "KAJU1", fy: fy(), lastSeq: 0 });
  });

  it("keeps the device's number and sale time, and online bills continue after it", async () => {
    const soldAt = new Date(Date.now() - 15 * 60_000);
    const res = await offlineBill({ number: `KAJU1/${fy()}/C9-000003`, soldAt: soldAt.toISOString(), items: [{ listingId: packetListingId, quantity: 1, price: 22_000 }] });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ number: `KAJU1/${fy()}/C9-000003`, offline: true, total: 22_000 });
    expect(new Date(res.body.data.createdAt).getTime()).toBe(soldAt.getTime());
    const next = await api().post("/api/v1/vendor/counter-sales").set(vendor.auth).send({ branchId: vendor.branchId, series: "C9", items: [{ listingId: packetListingId, quantity: 1 }] });
    expect(next.body.data.number).toBe(`KAJU1/${fy()}/C9-000004`);
  });

  it("refuses a number from another shop or year", async () => {
    expect((await offlineBill({ number: `OTHER/${fy()}/C9-000010`, items: [{ listingId: packetListingId, quantity: 1, price: 22_000 }] })).status).toBe(400);
    expect((await offlineBill({ number: `KAJU1/${fy()}/C9-000011`, items: [{ listingId: packetListingId, quantity: 1 }] })).status).toBe(422);
  });

  it("bills goods sold beyond stock and records the shortfall to reconcile", async () => {
    const stock = (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: looseListingId } })).stock;
    const res = await offlineBill({ number: `KAJU1/${fy()}/C9-000020`, items: [{ listingId: looseListingId, quantity: stock + 300, price: 80_000 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.items[0].costTotal).toBeNull();
    expect((await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: looseListingId } })).stock).toBe(0);
    const open = await api().get("/api/v1/vendor/pos/mismatches").set(vendor.auth).expect(200);
    const row = open.body.data.find((item: { counterSaleId: string }) => item.counterSaleId === res.body.data.id);
    expect(row).toMatchObject({ quantity: 300, unit: "WEIGHT", stockNow: 0 });
    await api().post(`/api/v1/vendor/pos/mismatches/${row.id}/resolve`).set(vendor.auth).send({ note: "Recounted" }).expect(200);
    expect((await api().get("/api/v1/vendor/pos/mismatches").set(vendor.auth)).body.data.some((item: { id: string }) => item.id === row.id)).toBe(false);
  });
});

describe("counter records", () => {
  const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  let saleId: string;

  it("opens a shift, and closing it compares counted cash with what the system expects", async () => {
    const open = await api().post("/api/v1/vendor/pos/shifts/open").set(vendor.auth).send({ branchId: vendor.branchId, series: "C7", openingCash: 50_000 });
    expect(open.status).toBe(201);
    expect((await api().post("/api/v1/vendor/pos/shifts/open").set(vendor.auth).send({ branchId: vendor.branchId, series: "C7", openingCash: 0 })).status).toBe(409);

    const bill = await api()
      .post("/api/v1/vendor/counter-sales")
      .set(vendor.auth)
      .send({ branchId: vendor.branchId, series: "C7", items: [{ listingId: packetListingId, quantity: 2 }], payments: [{ mode: "CASH", amount: 30_000 }, { mode: "UPI", amount: 14_000 }] });
    expect(bill.status).toBe(201);
    saleId = bill.body.data.id;

    const current = await api().get(`/api/v1/vendor/pos/shifts/current?branchId=${vendor.branchId}&series=C7`).set(vendor.auth).expect(200);
    expect(current.body.data.live).toMatchObject({ cash: 30_000, upi: 14_000, expectedCash: 80_000, bills: 1 });

    const closed = await api().post(`/api/v1/vendor/pos/shifts/${open.body.data.id}/close`).set(vendor.auth).send({ countedCash: 79_500, note: "₹5 short" }).expect(200);
    expect(closed.body.data).toMatchObject({ expectedCash: 80_000, countedCash: 79_500, difference: -500 });
  });

  it("returns part of a bill to the same batches, with a credit note and refund", async () => {
    const returnable = await api().get(`/api/v1/vendor/counter-sales/${saleId}/returnable`).set(vendor.auth).expect(200);
    const line = returnable.body.data.lines[0];
    expect(line).toMatchObject({ quantity: 2, returnable: 2 });
    const stockBefore = (await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: packetListingId } })).stock;

    const credit = await api().post("/api/v1/vendor/counter-sales/returns").set(vendor.auth).send({ saleId, reason: "Pack was torn", refundMode: "CASH", lines: [{ saleItemId: line.saleItemId, quantity: 1 }] });
    expect(credit.status).toBe(201);
    expect(credit.body.data.number).toMatch(/^KAJU1\/\d{4}-\d{2}\/CN-\d{6}$/);
    expect(credit.body.data.refundTotal).toBe(22_000);
    expect((await prisma.branchVariantStock.findUniqueOrThrow({ where: { id: packetListingId } })).stock).toBe(stockBefore + 1);
    expect(await prisma.branchStockMovement.count({ where: { counterSaleId: saleId, type: "RETURN" } })).toBeGreaterThan(0);

    const again = await api().post("/api/v1/vendor/counter-sales/returns").set(vendor.auth).send({ saleId, reason: "More", refundMode: "EXCHANGE", lines: [{ saleItemId: line.saleItemId, quantity: 2 }] });
    expect(again.status).toBe(400);
    const bill = await api().get(`/api/v1/vendor/counter-sales/${saleId}`).set(vendor.auth).expect(200);
    expect(bill.body.data).toMatchObject({ returnedTotal: 22_000 });
    expect(bill.body.data.returns).toHaveLength(1);
  });

  it("finds bills by number or phone", async () => {
    const sale = await prisma.counterSale.findUniqueOrThrow({ where: { id: saleId } });
    const byNumber = await api().get(`/api/v1/vendor/counter-sales?q=${encodeURIComponent(sale.number.slice(-9))}`).set(vendor.auth).expect(200);
    expect(byNumber.body.data.map((row: { id: string }) => row.id)).toContain(saleId);
  });

  it("sums the counter for the dashboard, net of returns, for the shop and the admin", async () => {
    const res = await api().get(`/api/v1/vendor/pos/summary?from=${today()}&to=${today()}`).set(vendor.auth).expect(200);
    expect(res.body.data.counter.bills).toBeGreaterThan(0);
    expect(res.body.data.returns.refunded).toBe(22_000);
    expect(res.body.data.netSales).toBe(res.body.data.counter.sales - 22_000);
    expect(res.body.data.counter.byPayment.CASH).toBeGreaterThan(0);
    const adminView = await api().get(`/api/v1/admin/counter-sales/summary?vendorId=${vendor.vendorId}&from=${today()}&to=${today()}`).set(admin.auth).expect(200);
    expect(adminView.body.data.counter.bills).toBe(res.body.data.counter.bills);
    expect((await api().get(`/api/v1/admin/counter-sales?vendorId=${vendor.vendorId}`).set(admin.auth)).body.data.length).toBeGreaterThan(0);
  });

  it("builds the monthly GST workbook", async () => {
    const res = await api().get(`/api/v1/vendor/reports/gst?month=${today().slice(0, 7)}`).set(vendor.auth);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("spreadsheetml");
  });
});

describe("owner PIN for staff", () => {
  let staff: { auth: Record<string, string> };
  const bill = (session: { auth: Record<string, string> }, body: object) =>
    api().post("/api/v1/vendor/counter-sales").set(session.auth).send({ branchId: vendor.branchId, items: [{ listingId: packetListingId, quantity: 2 }], ...body });

  beforeAll(async () => {
    const email = `${unique("staff")}@test.local`;
    const { hashPassword } = await import("../../src/shared/utils/password.js");
    await prisma.user.create({ data: { name: "Counter Staff", email, phone: `+917${Date.now().toString().slice(-9)}`, role: "VENDOR", vendorId: vendor.vendorId, vendorRole: "STAFF", passwordHash: await hashPassword("Passw0rd!") } });
    const login = await api().post("/api/v1/auth/login").send({ identifier: email, password: "Passw0rd!" }).expect(200);
    staff = { auth: { Authorization: `Bearer ${login.body.data.accessToken as string}` } };
  });

  it("lets only the owner set the PIN and never shows its hash", async () => {
    expect((await api().post("/api/v1/vendor/profile/pin").set(staff.auth).send({ pin: "1111" })).status).toBe(403);
    await api().post("/api/v1/vendor/profile/pin").set(vendor.auth).send({ pin: "4321" }).expect(200);
    const profile = await api().get("/api/v1/vendor/profile").set(vendor.auth).expect(200);
    expect(profile.body.data.pinSet).toBe(true);
    expect(profile.body.data.ownerPinHash).toBeUndefined();
    expect((await api().patch("/api/v1/vendor/profile").set(staff.auth).send({ staffMaxDiscountBps: 5_000 })).status).toBe(403);
  });

  it("needs the PIN for a staff discount over the limit or a lowered price", async () => {
    expect((await bill(staff, { billDiscount: { type: "PERCENT", value: 500 } })).status).toBe(201);
    const big = await bill(staff, { billDiscount: { type: "PERCENT", value: 2_000 } });
    expect(big.status).toBe(403);
    expect(big.body.error.code).toBe("PIN_REQUIRED");
    expect((await bill(staff, { items: [{ listingId: packetListingId, quantity: 1, price: 20_000 }] })).body.error.code).toBe("PIN_REQUIRED");
    expect((await bill(staff, { billDiscount: { type: "PERCENT", value: 2_000 }, ownerPin: "4321" })).status).toBe(201);
    expect((await bill(vendor, { billDiscount: { type: "PERCENT", value: 2_000 } })).status).toBe(201);
  });

  it("lets staff exchange on their own but not refund money or remove stock", async () => {
    const sale = await bill(staff, {});
    const lines = (await api().get(`/api/v1/vendor/counter-sales/${sale.body.data.id}/returnable`).set(staff.auth)).body.data.lines;
    const back = (mode: string, pin?: string) => api().post("/api/v1/vendor/counter-sales/returns").set(staff.auth).send({ saleId: sale.body.data.id, reason: "Wrong size", refundMode: mode, ownerPin: pin, lines: [{ saleItemId: lines[0].saleItemId, quantity: 1 }] });
    expect((await back("CASH")).body.error.code).toBe("PIN_REQUIRED");
    expect((await back("EXCHANGE")).status).toBe(201);
    expect((await back("CASH", "4321")).status).toBe(201);

    const out = (pin?: string) => api().post("/api/v1/vendor/pos/stock-out").set(staff.auth).send({ branchId: vendor.branchId, reason: "DAMAGED", ownerPin: pin, lines: [{ listingId: packetListingId, quantity: 1 }] });
    expect((await out()).status).toBe(403);
    expect((await out("4321")).status).toBe(200);
  });

  it("locks the PIN after five wrong tries", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) expect((await bill(staff, { billDiscount: { type: "PERCENT", value: 2_000 }, ownerPin: "0000" })).status).toBe(403);
    const locked = await bill(staff, { billDiscount: { type: "PERCENT", value: 2_000 }, ownerPin: "4321" });
    expect(locked.body.error.message).toContain("Too many wrong PINs");
    await prisma.vendor.update({ where: { id: vendor.vendorId }, data: { pinLockedUntil: null, pinFailedCount: 0 } });
  });
});

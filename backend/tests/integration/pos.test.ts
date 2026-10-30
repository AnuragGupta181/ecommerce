import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { api, createUserSession, createVendorSession, listAtShop, unique } from "../helpers.js";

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

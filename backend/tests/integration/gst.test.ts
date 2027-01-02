import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { api, createUserSession, createVendorSession, listAtShop, TEST_POINT, unique } from "../helpers.js";

const GSTIN = "27AAPFU0939F1ZV";
type Session = Awaited<ReturnType<typeof createUserSession>>;
type Shop = Awaited<ReturnType<typeof createVendorSession>>;

let admin: Session;
let customer: Session;
let parentId: string;
let childId: string;
let addressId: string;
let otherStateId: string;

const variant = () => ({ sku: unique("GST-"), mrp: 10_500, price: 10_500 });
const addProduct = async (body: object) => (await api().post("/api/v1/admin/products").set(admin.auth).send({ name: unique("Rice "), categoryId: childId, variants: [variant()], ...body }).expect(201)).body.data;
const addShopProduct = async (shop: Shop, body: object) =>
  (await api().post("/api/v1/vendor/products").set(shop.auth).send({ branchId: shop.branchId, name: unique("Shop rice "), categoryId: childId, variants: [{ ...variant(), stock: 5 }], ...body }).expect(201)).body.data;
const addAddress = async (state: string) =>
  (await api().post("/api/v1/addresses").set(customer.auth).send({ name: "Asha", phone: "9876543210", line1: "12 MG Road", city: "Delhi", state, pincode: "110001", ...TEST_POINT }).expect(201)).body.data.id as string;
const order = (variantId: string, branchId: string, address = addressId) =>
  api().post("/api/v1/orders").set(customer.auth).send({ addressId: address, branchId, paymentMethod: "COD", items: [{ variantId, quantity: 2 }] });

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  customer = await createUserSession();
  parentId = (await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Grocery "), gstRateBps: 500, hsnCode: "1006" }).expect(201)).body.data.id;
  childId = (await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Rice "), parentId }).expect(201)).body.data.id;
  addressId = await addAddress("Delhi");
  otherStateId = await addAddress("Uttar Pradesh");
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

describe("GST defaults", () => {
  it("gives a new product its parent category's rate and HSN", async () => {
    expect(await addProduct({})).toMatchObject({ gstRateBps: 500, hsnCode: "1006", gstStatus: "CONFIRMED" });
  });

  it("marks a product with no rate anywhere as unset and lists it for the admin", async () => {
    const bare = (await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Misc ") }).expect(201)).body.data.id;
    const product = await addProduct({ categoryId: bare });
    expect(product.gstStatus).toBe("UNSET");
    const todo = await api().get("/api/v1/admin/products").set(admin.auth).query({ gstStatus: "todo", categoryId: bare }).expect(200);
    expect(todo.body.data.map((row: { id: string }) => row.id)).toEqual([product.id]);
    const saved = await api().patch(`/api/v1/admin/products/${product.id}`).set(admin.auth).send({ gstRateBps: 0 }).expect(200);
    expect(saved.body.data.gstStatus).toBe("CONFIRMED");
  });

  it("refuses a category rate that is not in settings", async () => {
    expect((await api().patch(`/api/v1/admin/categories/${childId}`).set(admin.auth).send({ gstRateBps: 1_234 })).status).toBe(422);
  });

  it("asks the admin to check a rate a shop chose differently", async () => {
    const shop = await createVendorSession();
    expect((await addShopProduct(shop, {})).gstStatus).toBe("CONFIRMED");
    expect((await addShopProduct(shop, { gstRateBps: 0 })).gstStatus).toBe("NEEDS_REVIEW");
  });
});

describe("GST on online orders", () => {
  it("saves the rate with the order, so a later change leaves the invoice and report alone", async () => {
    const shop = await createVendorSession();
    await api().patch("/api/v1/vendor/profile").set(shop.auth).send({ gstScheme: "REGULAR", gstin: GSTIN }).expect(200);
    const product = await addProduct({});
    await listAtShop(shop, product.variants[0].id, { price: 10_500, mrp: 10_500, stock: 5 });
    const placed = await order(product.variants[0].id, shop.branchId);
    expect(placed.status).toBe(201);
    await api().patch(`/api/v1/admin/products/${product.id}`).set(admin.auth).send({ gstRateBps: 1_800 }).expect(200);

    const saved = await prisma.order.findUniqueOrThrow({ where: { id: placed.body.data.id }, include: { items: true } });
    expect(saved).toMatchObject({ gstScheme: "REGULAR", vendorGstin: GSTIN, interState: false });
    expect(saved.items[0]).toMatchObject({ hsnCode: "1006", gstRateBps: 500, taxable: 20_000, tax: 1_000 });
    const pdf = await api().get(`/api/v1/documents/invoice/${saved.id}`).set(customer.auth).expect(200);
    expect(pdf.headers["content-type"]).toContain("pdf");

    await prisma.order.update({ where: { id: saved.id }, data: { status: "DELIVERED", deliveredAt: new Date() } });
    const month = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 7);
    const res = await api().get(`/api/v1/vendor/reports/gst?month=${month}`).set(shop.auth).buffer(true).parse((stream, done) => {
      const chunks: Buffer[] = [];
      stream.on("data", (chunk: Buffer) => chunks.push(chunk));
      stream.on("end", () => done(null, Buffer.concat(chunks)));
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);
    const sheet = workbook.getWorksheet("Online orders")!;
    const row = (sheet.getRow(sheet.rowCount).values as unknown[]).slice(4, 9);
    expect(row).toEqual([200, 5, 5, 0, 210]);
  });

  it("charges IGST across a state border for a registered shop", async () => {
    const shop = await createVendorSession();
    await api().patch("/api/v1/vendor/profile").set(shop.auth).send({ gstScheme: "REGULAR", gstin: GSTIN }).expect(200);
    const product = await addShopProduct(shop, {});
    const placed = await order(product.variants[0].id, shop.branchId, otherStateId);
    expect(placed.status).toBe(201);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: placed.body.data.id } })).interState).toBe(true);
  });

  it("stops a shop without GST from selling into another state", async () => {
    const shop = await createVendorSession();
    const product = await addShopProduct(shop, {});
    const variantId = product.variants[0].id as string;
    const body = { addressId: otherStateId, branchId: shop.branchId, items: [{ variantId, quantity: 2 }] };
    const quote = await api().post("/api/v1/orders/quote").set(customer.auth).send(body).expect(200);
    expect(quote.body.data.deliverable).toBe(false);
    const refused = await order(variantId, shop.branchId, otherStateId);
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toMatch(/own state/);
    expect((await order(variantId, shop.branchId)).status).toBe(201);
  });
});

describe("GST before a shop is approved", () => {
  it("rejects a wrong GSTIN and holds approval until a number is given", async () => {
    const shop = await createVendorSession();
    expect((await api().patch("/api/v1/vendor/profile").set(shop.auth).send({ gstin: "27AAPFU0939F1ZW" })).status).toBe(422);
    await prisma.vendor.update({ where: { id: shop.vendorId }, data: { status: "PENDING" } });
    const approve = () => api().post(`/api/v1/admin/vendors/${shop.vendorId}/status`).set(admin.auth).send({ action: "approve" });
    const held = await approve();
    expect(held.status).toBe(400);
    expect(held.body.error.message).toMatch(/enrolment number/);
    await api().patch(`/api/v1/admin/vendors/${shop.vendorId}`).set(admin.auth).send({ gstEnrolmentNo: "09abc123xyz" }).expect(200);
    expect((await approve()).body.data.status).toBe("APPROVED");
  });
});

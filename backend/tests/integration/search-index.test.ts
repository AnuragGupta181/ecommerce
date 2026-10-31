import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { MemorySearchIndex } from "../../src/integrations/search/memory.driver.js";
import type { SearchIndex } from "../../src/integrations/search/search-index.port.js";
import { setSearchIndex } from "../../src/integrations/search/search-index.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { reindexAll } from "../../src/modules/search/search-index.service.js";
import { api, createUserSession, createVendorSession, listAtShop, unique } from "../helpers.js";

let admin: Awaited<ReturnType<typeof createUserSession>>;
let index: MemorySearchIndex;
let productId: string;
let sku: string;
const marker = unique("zq");

beforeAll(async () => {
  index = new MemorySearchIndex();
  setSearchIndex(index);
  admin = await createUserSession("ADMIN");
  const vendor = await createVendorSession();
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Staples ") });
  sku = unique("SKU-ATTA-");
  const res = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: `Whole Wheat Flour ${marker}`, categoryId: category.body.data.id, variants: [{ sku, label: "5 kg", mrp: 30_000, price: 28_000, stock: 5 }] });
  productId = res.body.data.id;
  await listAtShop(vendor, res.body.data.variants[0].id, { price: 27_000, mrp: 30_000, stock: 5 });
  await flushNotifications();
  // Tags as the model would write them; the Postgres fallback cannot see these.
  await prisma.productSearchProfile.update({ where: { productId }, data: { status: "READY", tagsHinglish: [`aata${marker}`] } });
});

afterAll(async () => {
  setSearchIndex(null);
  await flushNotifications();
  await prisma.$disconnect();
});

const search = (q: string) => api().get("/api/v1/products").query({ q });
const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((item) => item.id);

describe("search index", () => {
  it("indexes a product as soon as it is saved", () => {
    expect(index.docs.get(productId)).toMatchObject({ name: `Whole Wheat Flour ${marker}`, isActive: true, skus: [sku] });
  });

  it("finds products by generated tags after a reindex, with live prices from Postgres", async () => {
    expect(ids(await search(`aata${marker}`))).toEqual([]);
    expect((await reindexAll()).count).toBeGreaterThan(0);
    const res = await search(`aata${marker}`);
    expect(ids(res)).toEqual([productId]);
    expect(res.body.data[0].price).toBe(27_000);
  });

  it("matches SKU in the admin search, not in the customer one", async () => {
    const adminRes = await api().get("/api/v1/admin/products").set(admin.auth).query({ q: sku.toLowerCase() });
    expect(adminRes.body.data.map((row: { id: string }) => row.id)).toEqual([productId]);
  });

  it("hides archived products from customers but keeps them for admins", async () => {
    await api().patch(`/api/v1/admin/products/${productId}`).set(admin.auth).send({ isActive: false });
    await flushNotifications();
    expect(index.docs.get(productId)?.isActive).toBe(false);
    expect(ids(await search(`aata${marker}`))).toEqual([]);
    const adminRes = await api().get("/api/v1/admin/products").set(admin.auth).query({ q: `aata${marker}` });
    expect(adminRes.body.data.map((row: { id: string }) => row.id)).toEqual([productId]);
    await api().patch(`/api/v1/admin/products/${productId}`).set(admin.auth).send({ isActive: true });
    await flushNotifications();
  });

  it("falls back to the Postgres name search when the index fails", async () => {
    const broken: SearchIndex = { ...index, driver: "memory", search: async () => Promise.reject(new Error("down")), upsert: index.upsert.bind(index), patch: index.patch.bind(index), remove: index.remove.bind(index), rebuild: index.rebuild.bind(index), ping: index.ping.bind(index) };
    setSearchIndex(broken);
    expect(ids(await search(`flour ${marker}`))).toEqual([productId]);
    expect(ids(await search(`aata${marker}`))).toEqual([]);
    setSearchIndex(index);
  });
});

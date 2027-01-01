import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { setSearchIndex } from "../../src/integrations/search/search-index.js";
import { api, createUserSession, createVendorSession, listAtShop, unique } from "../helpers.js";

/** Product search with no search index, which is how production runs without Typesense. */
let admin: Awaited<ReturnType<typeof createUserSession>>;
let vendor: Awaited<ReturnType<typeof createVendorSession>>;
let categoryId: string;
// Letters only, so a marked word stays one word.
const marker = unique("q").replace(/[0-9]/g, (digit) => "abcdefghij"[Number(digit)] ?? "x");
const word = (text: string) => `${text}${marker}`;
const riceSku = unique("RICE-");
const product: Record<"rice" | "flour" | "typo" | "unlisted", string> = { rice: "", flour: "", typo: "", unlisted: "" };

async function createProduct(name: string, options: { sku?: string; listed?: boolean; tags?: Record<string, string[]> } = {}) {
  const res = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name, categoryId, variants: [{ sku: options.sku ?? unique("SKU-"), label: "1 kg", mrp: 10_000, price: 9_000, stock: 5 }] });
  expect(res.status).toBe(201);
  if (options.listed !== false) await listAtShop(vendor, res.body.data.variants[0].id, { price: 9_000, mrp: 10_000, stock: 5 });
  if (options.tags) await prisma.productSearchProfile.update({ where: { productId: res.body.data.id }, data: { status: "READY", ...options.tags } });
  return res.body.data.id as string;
}

beforeAll(async () => {
  setSearchIndex(null);
  admin = await createUserSession("ADMIN");
  vendor = await createVendorSession();
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: `Staples ${word("anaj")}` });
  categoryId = category.body.data.id;
  product.rice = await createProduct(`Basmati Rice ${word("gold")}`, {
    sku: riceSku,
    tags: {
      tagsEn: [word("grain")],
      tagsHi: [`चावल${marker}`, `सब्ज़ी${marker}`],
      tagsHinglish: [`kachcha ${word("chawal")}`],
      tagsLocal: [word("chaur")],
      synonyms: [word("biryani")],
      misspellings: [word("ryce")],
    },
  });
  // The same word sits in a name, a tag and a misspelling of three products.
  product.flour = await createProduct(`Wheat Flour ${word("silver")}`, { tags: { tagsHinglish: [word("gold")] } });
  product.typo = await createProduct(`Jaggery ${word("bronze")}`, { tags: { misspellings: [word("gold")] } });
  product.unlisted = await createProduct(`Unlisted ${word("gold")}`, { listed: false });
  await flushNotifications();
}, 60_000);

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

const ids = (items: { id: string }[]) => items.map((item) => item.id);
const search = async (q: string) => ids((await api().get("/api/v1/products").query({ q }).expect(200)).body.data);
const suggest = async (q: string) => ids((await api().get("/api/v1/products/suggestions").query({ q }).expect(200)).body.data.products);

describe("store search without an index", () => {
  it.each([
    ["Hindi", () => `चावल${marker}`],
    ["Hindi typed without the nukta", () => `सब्जी${marker}`],
    ["Hinglish", () => word("chawal")],
    ["a local word", () => word("chaur")],
    ["an English tag", () => word("grain")],
    ["a synonym", () => word("biryani")],
    ["a listed misspelling", () => word("ryce")],
    ["capital letters", () => word("chaur").toUpperCase()],
    ["a half-typed word", () => word("chaur").slice(0, -1)],
    ["words from the name and a tag together", () => `basmati ${word("chawal")}`],
  ])("finds a product by %s", async (_label, q) => {
    expect(await search(q())).toEqual([product.rice]);
    expect(await suggest(q())).toEqual([product.rice]);
  });

  it("finds products by category name", async () => {
    expect((await search(word("anaj"))).sort()).toEqual([product.rice, product.flour, product.typo].sort());
  });

  it("returns nothing when a word matches nowhere, or is only the end of a tag", async () => {
    expect(await search(word("nothing"))).toEqual([]);
    expect(await search(`basmati ${word("nothing")}`)).toEqual([]);
    expect(await search(word("haur"))).toEqual([]);
    expect(await search("%")).toEqual([]);
  });

  it("ranks a name match above a tag match, and a misspelling last", async () => {
    const expected = [product.rice, product.flour, product.typo];
    await prisma.product.update({ where: { id: product.typo }, data: { soldCount: 500 } });
    expect(await search(word("gold"))).toEqual(expected);
    expect(await suggest(word("gold"))).toEqual(expected);
  });

  it("keeps the other filters, paging and facets", async () => {
    const page = await api().get("/api/v1/products").query({ q: word("gold"), limit: 1, page: 2 }).expect(200);
    expect(ids(page.body.data)).toEqual([product.flour]);
    expect(page.body.meta.total).toBe(3);
    expect(ids((await api().get("/api/v1/products").query({ q: word("gold"), minPrice: 999_999 }).expect(200)).body.data)).toEqual([]);
    const facets = await api().get("/api/v1/products/facets").query({ q: word("chaur") }).expect(200);
    expect(facets.body.data.price).toEqual({ min: 9_000, max: 9_000 });
  });
});

describe("staff search without an index", () => {
  const adminSearch = async (q: string) => ids((await api().get("/api/v1/admin/products").set(admin.auth).query({ q }).expect(200)).body.data);
  const catalogSearch = async (q: string) => ids((await api().get("/api/v1/vendor/listings/catalog").set(vendor.auth).query({ q }).expect(200)).body.data);

  it("finds products by tag, unlisted ones included", async () => {
    for (const find of [adminSearch, catalogSearch]) {
      expect(await find(word("chaur"))).toEqual([product.rice]);
      expect(await find(word("gold"))).toContain(product.unlisted);
    }
  });

  it("finds products by part of a SKU, which the store does not", async () => {
    const part = riceSku.slice(2);
    expect(await adminSearch(part)).toEqual([product.rice]);
    expect(await catalogSearch(part)).toEqual([product.rice]);
    expect(await search(part)).toEqual([]);
  });

  it("finds a shop's own stock by tag", async () => {
    const res = await api().get("/api/v1/vendor/listings").set(vendor.auth).query({ q: word("chaur") }).expect(200);
    expect(res.body.data.map((row: { product: { id: string } }) => row.product.id)).toEqual([product.rice]);
  });

  it("shows archived products to the admin only", async () => {
    await prisma.product.update({ where: { id: product.typo }, data: { isActive: false } });
    expect(await adminSearch(word("bronze"))).toEqual([product.typo]);
    expect(await catalogSearch(word("bronze"))).toEqual([]);
    expect(await search(word("bronze"))).toEqual([]);
  });
});

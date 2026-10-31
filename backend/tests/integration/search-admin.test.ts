import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { setCacheStore } from "../../src/infra/cache/cache.js";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";
import { prisma } from "../../src/infra/db/prisma.js";
import { parseAiConfig, setAiConfig } from "../../src/integrations/ai/ai-config.js";
import { resetKeyCursors } from "../../src/integrations/ai/key-pool.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { MemorySearchIndex } from "../../src/integrations/search/memory.driver.js";
import { setSearchIndex } from "../../src/integrations/search/search-index.js";
import { api, createUserSession, createVendorSession, unique } from "../helpers.js";

let admin: Awaited<ReturnType<typeof createUserSession>>;
let vendor: Awaited<ReturnType<typeof createVendorSession>>;
let otherVendor: Awaited<ReturnType<typeof createVendorSession>>;
let index: MemorySearchIndex;
let categoryId: string;
let platformProductId: string;
let vendorProductId: string;

const answer = { en: ["mustard oil"], hi: ["सरसों का तेल"], hinglish: ["sarson ka tel"], local: ["karua tel"], synonyms: [], misspellings: ["mustrd oil"] };
const chat = (body: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(body) } }] });

function fakeAi(answers: Response[]) {
  resetKeyCursors();
  setAiConfig(parseAiConfig({ AI_PROVIDERS: "fake", AI_TAG_CHAIN: "fake", FAKE_BASE_URL: "https://ai.test/v1", FAKE_CHAT_MODEL: "m1" }));
  vi.stubGlobal("fetch", vi.fn(async () => answers.shift() ?? new Response("none", { status: 500 })));
}

beforeAll(async () => {
  setCacheStore(new MemoryKvStore());
  index = new MemorySearchIndex();
  setSearchIndex(index);
  admin = await createUserSession("ADMIN");
  vendor = await createVendorSession();
  otherVendor = await createVendorSession();
  categoryId = (await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Oils ") })).body.data.id;
  const platform = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: unique("Mustard Oil "), categoryId, variants: [{ sku: unique("OIL-"), label: "1 L", mrp: 20_000, price: 18_000, stock: 1 }] });
  platformProductId = platform.body.data.id;
  const own = await api()
    .post("/api/v1/vendor/products")
    .set(vendor.auth)
    .send({ name: unique("Ghani Oil "), categoryId, branchId: vendor.branchId, variants: [{ sku: unique("GH-"), label: "1 L", mrp: 22_000, price: 20_000, stock: 3 }] });
  expect(own.status).toBe(201);
  vendorProductId = own.body.data.id;
  await flushNotifications();
});

afterEach(() => {
  vi.unstubAllGlobals();
  setAiConfig(undefined);
});

afterAll(async () => {
  setSearchIndex(null);
  await flushNotifications();
  await prisma.$disconnect();
});

const tagsPath = (base: string, id: string) => `/api/v1/${base}/products/${id}/search-tags`;

describe("admin search tags", () => {
  it("returns tags grouped by bucket with their state", async () => {
    const res = await api().get(tagsPath("admin", platformProductId)).set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "PENDING", lockedBuckets: [], canEdit: true, buckets: { tagsEn: [], tagsHi: [] } });
  });

  it("saves a hand edit, locks the bucket, audits it and reindexes the product", async () => {
    const res = await api().put(tagsPath("admin", platformProductId)).set(admin.auth).send({ buckets: { tagsLocal: ["  Karua   Tel", "karua tel", "कड़ुआ तेल"] } });
    expect(res.status).toBe(200);
    expect(res.body.data.buckets.tagsLocal).toEqual(["karua tel", "कड़ुआ तेल"]);
    expect(res.body.data.lockedBuckets).toEqual(["tagsLocal"]);
    await flushNotifications();
    expect(index.docs.get(platformProductId)?.tagsLocal).toEqual(["karua tel", "कड़ुआ तेल"]);
    expect(await prisma.auditLog.count({ where: { action: "product.search_tags.update", entityId: platformProductId } })).toBe(1);
    expect((await api().put(tagsPath("admin", platformProductId)).set(admin.auth).send({ buckets: {} })).status).toBe(400);
  });

  it("regenerates now, keeping locked buckets unless they are named", async () => {
    fakeAi([chat(answer)]);
    const kept = await api().post(`${tagsPath("admin", platformProductId)}/regenerate`).set(admin.auth).send({});
    expect(kept.status).toBe(200);
    expect(kept.body.data).toMatchObject({ status: "READY", provider: "fake", buckets: { tagsEn: ["mustard oil"], tagsLocal: ["karua tel", "कड़ुआ तेल"] } });

    fakeAi([chat({ ...answer, local: ["kadua tel"] })]);
    const unlocked = await api().post(`${tagsPath("admin", platformProductId)}/regenerate`).set(admin.auth).send({ buckets: ["tagsLocal"] });
    expect(unlocked.body.data).toMatchObject({ lockedBuckets: [], buckets: { tagsLocal: ["kadua tel"] } });
  });

  it("answers 503 when no AI provider can generate tags", async () => {
    const res = await api().post(`${tagsPath("admin", vendorProductId)}/regenerate`).set(admin.auth).send({});
    expect(res.status).toBe(503);
    expect((await api().get(tagsPath("admin", vendorProductId)).set(admin.auth)).body.data.status).toBe("FAILED");
  });

  it("filters the product list by tag status and shows it per row", async () => {
    const res = await api().get("/api/v1/admin/products").set(admin.auth).query({ tagStatus: "ready", limit: 100 });
    const row = res.body.data.find((item: { id: string }) => item.id === platformProductId);
    expect(row?.tagStatus).toBe("READY");
    expect(res.body.data.some((item: { id: string }) => item.id === vendorProductId)).toBe(false);
  });

  it("reports status and rebuilds the index", async () => {
    const status = await api().get("/api/v1/admin/search/status").set(admin.auth);
    expect(status.body.data).toMatchObject({ index: { driver: "memory", ok: true }, ai: { tags: false, embed: false } });
    expect(status.body.data.profiles.READY).toBeGreaterThan(0);
    const rebuilt = await api().post("/api/v1/admin/search/reindex").set(admin.auth);
    expect(rebuilt.body.data.count).toBeGreaterThan(1);
    expect((await api().get("/api/v1/admin/search/status").set(vendor.auth)).status).toBe(403);
  });
});

describe("vendor search tags", () => {
  it("lets a vendor edit tags of products their shop created", async () => {
    const res = await api().put(tagsPath("vendor", vendorProductId)).set(vendor.auth).send({ buckets: { tagsHinglish: ["kachi ghani tel"] } });
    expect(res.status).toBe(200);
    expect(res.body.data.canEdit).toBe(true);
    expect(await prisma.auditLog.count({ where: { action: "product.search_tags.update", entityId: vendorProductId, vendorId: vendor.vendorId } })).toBe(1);
  });

  it("shows platform and other shops' products read-only", async () => {
    const view = await api().get(tagsPath("vendor", platformProductId)).set(vendor.auth);
    expect(view.status).toBe(200);
    expect(view.body.data.canEdit).toBe(false);
    expect((await api().put(tagsPath("vendor", platformProductId)).set(vendor.auth).send({ buckets: { tagsEn: ["x"] } })).status).toBe(403);
    expect((await api().put(tagsPath("vendor", vendorProductId)).set(otherVendor.auth).send({ buckets: { tagsEn: ["x"] } })).status).toBe(403);
    expect((await api().post(`${tagsPath("vendor", vendorProductId)}/regenerate`).set(otherVendor.auth).send({})).status).toBe(403);
  });

  it("finds catalog products by generated tags in the vendor catalog search", async () => {
    await api().post("/api/v1/admin/search/reindex").set(admin.auth);
    const res = await api().get("/api/v1/vendor/listings/catalog").set(vendor.auth).query({ q: "kachi ghani tel" });
    expect(res.status).toBe(200);
    expect(res.body.data.map((item: { id: string }) => item.id)).toEqual([vendorProductId]);
  });
});

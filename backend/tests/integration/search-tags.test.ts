import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cacheKeys } from "../../src/infra/cache/cache-keys.js";
import { setCacheStore, tryCache } from "../../src/infra/cache/cache.js";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";
import { prisma } from "../../src/infra/db/prisma.js";
import { parseAiConfig, setAiConfig } from "../../src/integrations/ai/ai-config.js";
import { resetKeyCursors } from "../../src/integrations/ai/key-pool.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { generateSearchTags, tagBatch } from "../../src/modules/search/search-profile.service.js";
import { api, createUserSession, unique } from "../helpers.js";

let admin: Awaited<ReturnType<typeof createUserSession>>;
let categoryId: string;
let productId: string;
let variantId: string;
let variantSku: string;

const modelAnswer = {
  en: ["Wheat Flour", "atta"],
  hi: ["आटा"],
  hinglish: ["aata", "gehu ka aata"],
  local: ["pisan"],
  synonyms: ["chakki atta"],
  misspellings: ["aatta"],
};

/** Turns AI on with a fake provider for one direct call; product saves in tests keep AI off. */
function withFakeAi(answers: Response[]) {
  setCacheStore(new MemoryKvStore());
  resetKeyCursors();
  setAiConfig(parseAiConfig({ AI_PROVIDERS: "fake", AI_TAG_CHAIN: "fake", FAKE_BASE_URL: "https://ai.test/v1", FAKE_API_KEYS: "secret-key", FAKE_CHAT_MODEL: "m1" }));
  vi.stubGlobal("fetch", vi.fn(async () => answers.shift() ?? new Response("none", { status: 500 })));
}
const chat = (body: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(body) } }] });
const profile = () => prisma.productSearchProfile.findUniqueOrThrow({ where: { productId } });

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
  const category = await api().post("/api/v1/admin/categories").set(admin.auth).send({ name: unique("Staples ") });
  categoryId = category.body.data.id;
  variantSku = unique("ATTA-");
  const res = await api()
    .post("/api/v1/admin/products")
    .set(admin.auth)
    .send({ name: unique("Chakki Atta "), categoryId, variants: [{ sku: variantSku, label: "5 kg", mrp: 30_000, price: 28_000, stock: 5 }] });
  productId = res.body.data.id;
  variantId = res.body.data.variants[0].id;
});

afterEach(() => {
  vi.unstubAllGlobals();
  setAiConfig(undefined);
});

afterAll(async () => {
  await flushNotifications();
  await prisma.$disconnect();
});

const patchProduct = (body: Record<string, unknown>) => api().patch(`/api/v1/admin/products/${productId}`).set(admin.auth).send(body);

describe("search tag profiles", () => {
  it("creates a PENDING profile when a product is saved", async () => {
    expect(await profile()).toMatchObject({ status: "PENDING", attempts: 0, sourceHash: null });
  });

  it("stores generated tags per language with the provider that wrote them", async () => {
    withFakeAi([chat(modelAnswer)]);
    expect(await generateSearchTags(productId)).toBe("tagged");
    expect(await profile()).toMatchObject({
      status: "READY",
      tagsEn: ["wheat flour", "atta"],
      tagsHi: ["आटा"],
      tagsHinglish: ["aata", "gehu ka aata"],
      provider: "fake",
      model: "m1",
    });
    withFakeAi([]);
    expect(await generateSearchTags(productId)).toBe("unchanged");
  });

  it("keeps tags READY on a price change and re-queues them on a name change", async () => {
    const variant = { id: variantId, sku: variantSku, label: "5 kg", mrp: 30_000, price: 26_000, stock: 5 };
    expect((await patchProduct({ variants: [variant] })).status).toBe(200);
    expect((await profile()).status).toBe("READY");
    expect((await patchProduct({ name: unique("Gehu Atta ") })).status).toBe(200);
    expect((await profile()).status).toBe("PENDING");
  });

  it("never overwrites a bucket that was edited by hand", async () => {
    await prisma.productSearchProfile.update({ where: { productId }, data: { tagsHi: ["गेहूं आटा"], lockedBuckets: ["tagsHi"] } });
    withFakeAi([chat({ ...modelAnswer, en: ["flour"], hi: ["मैदा"] })]);
    expect(await generateSearchTags(productId)).toBe("tagged");
    expect(await profile()).toMatchObject({ tagsEn: ["flour"], tagsHi: ["गेहूं आटा"] });
  });

  it("skips a product another instance is tagging right now", async () => {
    await patchProduct({ name: unique("Atta Busy ") });
    withFakeAi([chat(modelAnswer)]);
    await tryCache("lock", (kv) => kv.setIfAbsent(cacheKeys.searchTagLock(productId), 1, 60), false);
    expect(await generateSearchTags(productId)).toBe("busy");
    await tryCache("unlock", (kv) => kv.del(cacheKeys.searchTagLock(productId)), undefined);
    expect(await generateSearchTags(productId)).toBe("tagged");
  });

  it("marks FAILED without storing the key, and the batch stops when every provider fails", async () => {
    await patchProduct({ name: unique("Atta Fail ") });
    withFakeAi([]);
    expect(await generateSearchTags(productId)).toBe("failed");
    // Other files leave PENDING products too; with every provider down the first wave stops the run.
    expect((await tagBatch({ limit: 50 })).stopped).toBeDefined();
    const failed = await profile();
    expect(failed.status).toBe("FAILED");
    expect(failed.attempts).toBeGreaterThanOrEqual(1);
    expect(failed.lastError).not.toContain("secret-key");

    withFakeAi([chat(modelAnswer)]);
    expect(await generateSearchTags(productId)).toBe("tagged");
    expect(await profile()).toMatchObject({ status: "READY", attempts: 0, lastError: null });
  });
});

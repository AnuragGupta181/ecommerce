import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setCacheStore } from "../../src/infra/cache/cache.js";
import { setReadThroughEnabled } from "../../src/infra/cache/cached.js";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";
import { prisma } from "../../src/infra/db/prisma.js";
import { api, createUserSession, unique } from "../helpers.js";

let admin: Awaited<ReturnType<typeof createUserSession>>;

beforeAll(async () => {
  setCacheStore(new MemoryKvStore());
  setReadThroughEnabled(true);
  admin = await createUserSession("ADMIN");
});

afterAll(async () => {
  setReadThroughEnabled(false);
  await prisma.$disconnect();
});

describe("read-through cache", () => {
  it("serves cached categories until an admin edit bumps the version", async () => {
    const name = unique("Cached ");
    await api().get("/api/v1/categories").expect(200);

    // A write that skips the service is invisible until the TTL: proof the list is cached.
    const sneaky = await prisma.category.create({ data: { name: unique("Sneaky "), slug: unique("sneaky-") } });
    const before = await api().get("/api/v1/categories");
    expect(before.body.data.map((c: { id: string }) => c.id)).not.toContain(sneaky.id);

    await api().post("/api/v1/admin/categories").set(admin.auth).send({ name }).expect(201);
    const after = await api().get("/api/v1/categories");
    const names = after.body.data.map((c: { name: string }) => c.name);
    expect(names).toContain(name);
    expect(names).toContain(sneaky.name);
  });

  it("shows a settings change on the next read", async () => {
    await api().get("/api/v1/settings").expect(200);
    const storeName = unique("Store ");
    await api().patch("/api/v1/admin/settings").set(admin.auth).send({ storeName }).expect(200);
    const res = await api().get("/api/v1/settings");
    expect(res.body.data.storeName).toBe(storeName);
  });
});

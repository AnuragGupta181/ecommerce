import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KvStore } from "../../src/infra/cache/cache.port.js";
import { cacheHealth, setCacheStore, tryCache } from "../../src/infra/cache/cache.js";
import { bumpVersion, cached, setReadThroughEnabled } from "../../src/infra/cache/cached.js";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";

function failingStore(): KvStore {
  const fail = () => Promise.reject(new Error("redis down"));
  return { driver: "upstash", get: fail, mget: fail, set: fail, del: fail, incr: fail, setIfAbsent: fail, zincr: fail, ztop: fail, ping: fail };
}

describe("MemoryKvStore", () => {
  it("round-trips JSON, so Dates come back as strings like they would from Redis", async () => {
    const kv = new MemoryKvStore();
    await kv.set("k", { at: new Date("2026-01-01T00:00:00Z") });
    expect(await kv.get("k")).toEqual({ at: "2026-01-01T00:00:00.000Z" });
  });

  it("expires keys and keeps a counter's first deadline", async () => {
    vi.useFakeTimers();
    const kv = new MemoryKvStore();
    expect(await kv.incr("c", 10)).toBe(1);
    vi.advanceTimersByTime(6_000);
    expect(await kv.incr("c", 10)).toBe(2);
    vi.advanceTimersByTime(5_000);
    expect(await kv.incr("c", 10)).toBe(1);
    vi.useRealTimers();
  });

  it("locks with setIfAbsent until the key expires", async () => {
    vi.useFakeTimers();
    const kv = new MemoryKvStore();
    expect(await kv.setIfAbsent("lock", 1, 5)).toBe(true);
    expect(await kv.setIfAbsent("lock", 1, 5)).toBe(false);
    vi.advanceTimersByTime(5_000);
    expect(await kv.setIfAbsent("lock", 1, 5)).toBe(true);
    vi.useRealTimers();
  });

  it("counts sorted-set members and returns each key's top", async () => {
    const kv = new MemoryKvStore();
    for (const term of ["atta", "chini", "atta", "dal", "atta", "chini"]) await kv.zincr("day1", term, 60);
    await kv.zincr("day2", "tel", 60);
    expect(await kv.ztop(["day1", "day2", "none"], 2)).toEqual([
      [{ member: "atta", score: 3 }, { member: "chini", score: 2 }],
      [{ member: "tel", score: 1 }],
      [],
    ]);
  });
});

describe("cached", () => {
  beforeEach(() => {
    setCacheStore(new MemoryKvStore());
    setReadThroughEnabled(true);
  });
  afterEach(() => setReadThroughEnabled(false));

  it("loads once and serves the stored copy after", async () => {
    const load = vi.fn(async () => ({ n: 1 }));
    expect(await cached("a", { ttlSeconds: 60 }, load)).toEqual({ n: 1 });
    expect(await cached("a", { ttlSeconds: 60 }, load)).toEqual({ n: 1 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reloads after a version bump", async () => {
    let n = 0;
    const load = async () => ++n;
    const opts = { ttlSeconds: 60, versions: ["catalog" as const] };
    expect(await cached("b", opts, load)).toBe(1);
    expect(await cached("b", opts, load)).toBe(1);
    await bumpVersion("catalog");
    expect(await cached("b", opts, load)).toBe(2);
  });

  it("revives values read back from the store", async () => {
    const opts = { ttlSeconds: 60, revive: (raw: { at: Date }) => ({ at: new Date(raw.at) }) };
    await cached("c", opts, async () => ({ at: new Date(0) }));
    const hit = await cached("c", opts, async () => ({ at: new Date(1) }));
    expect(hit.at).toBeInstanceOf(Date);
    expect(hit.at.getTime()).toBe(0);
  });

  it("falls back to the loader when the store fails, and reports degraded", async () => {
    setCacheStore(failingStore());
    const load = vi.fn(async () => "fresh");
    expect(await cached("d", { ttlSeconds: 60, versions: ["shops"] }, load)).toBe("fresh");
    expect(await cached("d", { ttlSeconds: 60 }, load)).toBe("fresh");
    expect(load).toHaveBeenCalledTimes(2);
    expect(cacheHealth()).toBe("degraded");
  });
});

describe("tryCache", () => {
  it("skips the store while the breaker is open", async () => {
    const store = failingStore();
    const get = vi.spyOn(store, "get");
    setCacheStore(store);
    expect(await tryCache("x", (kv) => kv.get("k"), "fallback")).toBe("fallback");
    expect(await tryCache("x", (kv) => kv.get("k"), "fallback")).toBe("fallback");
    expect(get).toHaveBeenCalledTimes(1);
  });
});

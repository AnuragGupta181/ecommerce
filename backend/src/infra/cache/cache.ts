import { env, isTest } from "../../config/env.js";
import { logger } from "../logging/logger.js";
import type { CacheDriver, KvStore } from "./cache.port.js";
import { MemoryKvStore } from "./memory.driver.js";
import { UpstashKvStore } from "./upstash.driver.js";

/** After a failure, skip the cache for this long so an outage costs one timeout, not one per request. */
const BREAKER_MS = 10_000;
/** /health reports "degraded" while this instance has seen a cache error this recently. */
const DEGRADED_WINDOW_MS = 60_000;

function createStore(): KvStore {
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  // Tests always stay in-process, even when a developer's .env carries real keys.
  return url && token && !isTest ? new UpstashKvStore(url, token) : new MemoryKvStore();
}

let store = createStore();
let lastErrorAt = 0;

/**
 * Runs a cache operation and never throws: on failure it logs, opens the breaker and returns
 * `fallback`. Every cache use goes through here, which is what makes Redis optional.
 */
export async function tryCache<T>(op: string, fn: (kv: KvStore) => Promise<T>, fallback: T): Promise<T> {
  if (Date.now() - lastErrorAt < BREAKER_MS) return fallback;
  try {
    return await fn(store);
  } catch (err) {
    lastErrorAt = Date.now();
    logger.warn({ err, op }, "Cache unavailable, falling back");
    return fallback;
  }
}

/** Cheap, per-instance status for /health: no network call. */
export function cacheHealth(): CacheDriver | "degraded" {
  return Date.now() - lastErrorAt < DEGRADED_WINDOW_MS ? "degraded" : store.driver;
}

/** Live round trip, bypassing the breaker. Admin-only: it costs a command per call. */
export async function pingCache() {
  const startedAt = Date.now();
  try {
    await store.ping();
    return { driver: store.driver, ok: true, latencyMs: Date.now() - startedAt };
  } catch (err) {
    logger.warn({ err }, "Cache ping failed");
    return { driver: store.driver, ok: false, latencyMs: Date.now() - startedAt };
  }
}

/** Tests swap in a fresh or failing store. */
export function setCacheStore(next: KvStore) {
  store = next;
  lastErrorAt = 0;
}

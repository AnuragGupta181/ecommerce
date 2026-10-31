import type { Request } from "express";
import {
  ipKeyGenerator,
  MemoryStore,
  rateLimit,
  type IncrementResponse,
  type Options,
  type Store,
} from "express-rate-limit";
import { isTest } from "../../config/env.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { tryCache } from "../../infra/cache/cache.js";
import { clientIp } from "../http/client-ip.js";

const rateLimited = { error: { code: "RATE_LIMITED", message: "Too many requests, try again later" } };

/**
 * Fixed-window counter in Redis, shared by every serverless instance. When Redis is unreachable
 * it counts in this instance's memory instead: looser, but never blocks a request.
 */
class SharedStore implements Store {
  readonly localKeys = false;
  private windowMs = 60_000;
  private readonly fallback = new MemoryStore();

  constructor(readonly prefix: string) {}

  init(options: Options) {
    this.windowMs = options.windowMs;
    this.fallback.init(options);
  }

  async increment(key: string): Promise<IncrementResponse> {
    const window = Math.floor(Date.now() / this.windowMs);
    const ttlSeconds = Math.ceil(this.windowMs / 1000);
    const hits = await tryCache(
      "rate-limit",
      (kv) => kv.incr(cacheKeys.rateLimit(this.prefix, key, window), ttlSeconds),
      null,
    );
    if (hits === null) return this.fallback.increment(key);
    return { totalHits: hits, resetTime: new Date((window + 1) * this.windowMs) };
  }

  async decrement(key: string) {
    await this.fallback.decrement(key);
  }

  async resetKey(key: string) {
    const window = Math.floor(Date.now() / this.windowMs);
    await tryCache("rate-limit", (kv) => kv.del(cacheKeys.rateLimit(this.prefix, key, window)), undefined);
    await this.fallback.resetKey(key);
  }
}

const byIp = (req: Request) => ipKeyGenerator(clientIp(req));

// Each limiter keys on exactly one identity, so a caller cannot switch buckets by logging in or out.
function sharedLimiter(name: string, windowMs: number, limit: number, keyGenerator: (req: Request) => string) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    store: new SharedStore(name),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => isTest,
    message: rateLimited,
  });
}

/** Credential endpoints: register, login, password reset, vendor signup. */
export const authLimiter = sharedLimiter("auth", 15 * 60 * 1000, 30, byIp);
export const refreshLimiter = sharedLimiter("refresh", 60 * 1000, 60, byIp);
/** Search-as-you-type fires per keystroke; three ILIKE queries each. */
export const searchLimiter = sharedLimiter("search", 60 * 1000, 60, byIp);
/** Each call asks an AI model, so one vendor cannot fire them in a loop. Mount after `authenticate`. */
export const suggestLimiter = sharedLimiter("suggest", 60 * 1000, 20, (req) => req.auth?.userId ?? byIp(req));
/** Mount after `authenticate`. */
export const orderLimiter = sharedLimiter("order", 60 * 1000, 10, (req) => req.auth?.userId ?? byIp(req));

/**
 * Coarse flood guard on every API call. Deliberately per instance: sharing it would cost two Redis
 * commands per request, and the sensitive routes above already have shared limits.
 */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  keyGenerator: byIp,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => isTest,
  message: rateLimited,
});

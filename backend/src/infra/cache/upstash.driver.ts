import { Redis } from "@upstash/redis";
import { isProduction } from "../../config/env.js";
import type { KvStore } from "./cache.port.js";

/**
 * A cache that answers slower than the database it fronts is worse than none, so production
 * (same region as Upstash) gives up fast. A laptop talks to Upstash across the internet and
 * needs room for the TLS handshake.
 */
const REQUEST_TIMEOUT_MS = isProduction ? 300 : 1_500;

export class UpstashKvStore implements KvStore {
  readonly driver = "upstash" as const;
  private readonly redis: Redis;

  constructor(url: string, token: string) {
    this.redis = new Redis({
      url,
      token,
      // We serialize ourselves so a stored string like "123" never comes back as a number.
      automaticDeserialization: false,
      retry: false,
      enableTelemetry: false,
      signal: () => AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get<string>(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  }

  async mget<T>(keys: string[]): Promise<(T | null)[]> {
    if (keys.length === 0) return [];
    const raws = await this.redis.mget<(string | null)[]>(...keys);
    return raws.map((raw) => (raw === null ? null : (JSON.parse(raw) as T)));
  }

  async set(key: string, value: unknown, ttlSeconds?: number) {
    const json = JSON.stringify(value);
    if (ttlSeconds) await this.redis.set(key, json, { ex: ttlSeconds });
    else await this.redis.set(key, json);
  }

  async del(key: string) {
    await this.redis.del(key);
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    // One HTTP round trip; EXPIRE NX leaves an existing window's deadline alone.
    const [count] = await this.redis.pipeline().incr(key).expire(key, ttlSeconds, "NX").exec<[number, number]>();
    return count;
  }

  async setIfAbsent(key: string, value: unknown, ttlSeconds: number) {
    return (await this.redis.set(key, JSON.stringify(value), { nx: true, ex: ttlSeconds })) === "OK";
  }

  async zincr(key: string, member: string, ttlSeconds: number) {
    await this.redis.pipeline().zincrby(key, 1, member).expire(key, ttlSeconds, "NX").exec();
  }

  async ztop(keys: string[], count: number) {
    if (keys.length === 0) return [];
    const pipeline = this.redis.pipeline();
    for (const key of keys) pipeline.zrange(key, 0, count - 1, { rev: true, withScores: true });
    // WITHSCORES replies alternate member, score.
    const replies = await pipeline.exec<(string | number)[][]>();
    return replies.map((flat) => {
      const rows: { member: string; score: number }[] = [];
      for (let i = 0; i + 1 < flat.length; i += 2) rows.push({ member: String(flat[i]), score: Number(flat[i + 1]) });
      return rows;
    });
  }

  async ping() {
    await this.redis.ping();
  }
}

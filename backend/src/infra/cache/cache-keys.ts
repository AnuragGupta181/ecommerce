import { env } from "../../config/env.js";

/**
 * Every Redis key is built here. The environment is part of the prefix so local dev and the live
 * API can share one Upstash database without reading each other's entries; bump `v1` to orphan
 * every key at once after a breaking change in cached shapes.
 */
const PREFIX = `haat:${env.NODE_ENV}:v1`;

/** Version counters; a write bumps one and every cache entry built on it is skipped from then on. */
export type VersionName = "settings" | "catalog" | "shops" | "search" | `vendor:${string}`;

export const cacheKeys = {
  version: (name: VersionName) => `${PREFIX}:ver:${name}`,
  data: (...parts: (string | number)[]) => `${PREFIX}:data:${parts.join(":")}`,
  rateLimit: (limiter: string, client: string, window: number) => `${PREFIX}:rl:${limiter}:${client}:${window}`,
  loginFailures: (accountHash: string) => `${PREFIX}:login-fail:${accountHash}`,
  revokedUser: (userId: string) => `${PREFIX}:revoked:${userId}`,
  roadKm: (route: string) => `${PREFIX}:road-km:${route}`,
  // v2: places gained a state; older entries live for a month without one.
  geocode: (query: string) => `${PREFIX}:geocode:v2:${query}`,
  geocodeTurn: () => `${PREFIX}:geocode-turn`,
  aiKeyHealth: (provider: string, keyHash: string) => `${PREFIX}:ai:key:${provider}:${keyHash}`,
  searchTagLock: (productId: string) => `${PREFIX}:search:lock:${productId}`,
  queryEmbedding: (model: string, queryHash: string) => `${PREFIX}:emb:q:${model}:${queryHash}`,
  /** IST day (YYYY-MM-DD): one sorted set of search terms per day, counts as scores. */
  searchTrending: (day: string) => `${PREFIX}:search:trending:${day}`,
  searchZeroResults: (day: string) => `${PREFIX}:search:zero:${day}`,
};

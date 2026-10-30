import { env } from "../../config/env.js";

/**
 * Every Redis key is built here. The environment is part of the prefix so local dev and the live
 * API can share one Upstash database without reading each other's entries; bump `v1` to orphan
 * every key at once after a breaking change in cached shapes.
 */
const PREFIX = `haat:${env.NODE_ENV}:v1`;

/** Version counters; a write bumps one and every cache entry built on it is skipped from then on. */
export type VersionName = "settings" | "catalog" | "shops" | `vendor:${string}`;

export const cacheKeys = {
  version: (name: VersionName) => `${PREFIX}:ver:${name}`,
  data: (...parts: (string | number)[]) => `${PREFIX}:data:${parts.join(":")}`,
  rateLimit: (limiter: string, client: string, window: number) => `${PREFIX}:rl:${limiter}:${client}:${window}`,
  loginFailures: (accountHash: string) => `${PREFIX}:login-fail:${accountHash}`,
  revokedUser: (userId: string) => `${PREFIX}:revoked:${userId}`,
  roadKm: (route: string) => `${PREFIX}:road-km:${route}`,
};

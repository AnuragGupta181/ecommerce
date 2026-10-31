import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { tryCache } from "../../infra/cache/cache.js";
import { logger } from "../../infra/logging/logger.js";
import { sha256 } from "../../shared/utils/crypto.js";
import type { ProviderConfig } from "./ai-config.js";

/** What a failed call says about the key that made it. */
export type KeyVerdict =
  | { kind: "dead"; reason: string } // revoked, expired, out of credit
  | { kind: "cooldown"; seconds: number } // rate limited
  | { kind: "retry" }; // server or network trouble, not the key's fault

export interface KeySlot {
  /** Position in the env list; logs use this, never the key. */
  index: number;
  /** Empty string for keyless local providers. */
  key: string;
}

const DEAD_SECONDS = 24 * 60 * 60;
const NO_CREDIT_SECONDS = 60 * 60;
const MAX_COOLDOWN_SECONDS = 60 * 60;

/** Cooldowns live in Redis so every serverless instance skips a key one of them found broken. */
const healthKey = (provider: string, key: string) => cacheKeys.aiKeyHealth(provider, sha256(key).slice(0, 16));

const cursors = new Map<string, number>();

/**
 * Keys to try for one call, healthy ones only, starting one further along the list than the last call
 * on this instance. The pointer is per instance on purpose: sharing it would cost a Redis round trip on
 * every search-time embedding, and per-instance rotation spreads load just as well.
 */
export async function keysToTry(provider: ProviderConfig): Promise<KeySlot[]> {
  if (provider.keys.length === 0) return [{ index: 0, key: "" }];

  const start = cursors.get(provider.name) ?? 0;
  cursors.set(provider.name, (start + 1) % provider.keys.length);
  const ordered = provider.keys.map((_, offset) => (start + offset) % provider.keys.length);

  const now = Date.now();
  const health = await tryCache(
    "ai.keyHealth",
    (kv) => kv.mget<{ until: number }>(ordered.map((index) => healthKey(provider.name, provider.keys[index]!))),
    ordered.map(() => null),
  );
  return ordered
    .filter((_, position) => (health[position]?.until ?? 0) <= now)
    .map((index) => ({ index, key: provider.keys[index]! }));
}

export function verdictFor(status: number, retryAfter: string | null): KeyVerdict {
  if (status === 401 || status === 403) return { kind: "dead", reason: `HTTP ${status}` };
  // OpenRouter answers 402 when the account behind a key has no credit left.
  if (status === 402) return { kind: "dead", reason: "no credit" };
  if (status === 429) {
    const seconds = Number(retryAfter);
    return { kind: "cooldown", seconds: Number.isFinite(seconds) && seconds > 0 ? Math.min(Math.ceil(seconds), MAX_COOLDOWN_SECONDS) : 30 };
  }
  return { kind: "retry" };
}

export async function reportKey(provider: ProviderConfig, slot: KeySlot, verdict: KeyVerdict) {
  if (!slot.key || verdict.kind === "retry") return;
  const seconds = verdict.kind === "cooldown" ? verdict.seconds : verdict.reason === "no credit" ? NO_CREDIT_SECONDS : DEAD_SECONDS;
  logger.warn({ provider: provider.name, keyIndex: slot.index, verdict }, "AI key taken out of rotation");
  await tryCache(
    "ai.keyHealth.set",
    (kv) => kv.set(healthKey(provider.name, slot.key), { until: Date.now() + seconds * 1000 }, seconds),
    undefined,
  );
}

/** Tests start every case from the first key. */
export function resetKeyCursors() {
  cursors.clear();
}

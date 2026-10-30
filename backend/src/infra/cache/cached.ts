import { isTest } from "../../config/env.js";
import { cacheKeys, type VersionName } from "./cache-keys.js";
import { tryCache } from "./cache.js";

type Local = { value: unknown; expiresAt: number };

const L1_MAX_ENTRIES = 1_000;
/** How long an instance trusts its copy of a version counter: the extra staleness after another instance's write. */
const VERSION_L1_MS = 3_000;

const l1 = new Map<string, Local>();
// Integration tests write rows straight through Prisma, which never bumps a version; read through only when asked.
let readThroughEnabled = !isTest;

export function setReadThroughEnabled(enabled: boolean) {
  readThroughEnabled = enabled;
  l1.clear();
}

function fromL1<T>(key: string): T | undefined {
  const hit = l1.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    l1.delete(key);
    return undefined;
  }
  return hit.value as T;
}

function toL1(key: string, value: unknown, ms: number) {
  if (ms <= 0) return;
  if (l1.size >= L1_MAX_ENTRIES) l1.clear();
  l1.set(key, { value, expiresAt: Date.now() + ms });
}

/** Current versions, or null when the cache is unreachable (callers then skip caching altogether). */
async function readVersions(names: VersionName[]): Promise<string[] | null> {
  const known = names.map((name) => fromL1<string>(cacheKeys.version(name)));
  const missing = names.filter((_, i) => known[i] === undefined);
  if (missing.length === 0) return known as string[];

  const fetched = await tryCache(
    "versions",
    (kv) => kv.mget<string>(missing.map((name) => cacheKeys.version(name))),
    null,
  );
  if (!fetched) return null;

  let next = 0;
  return known.map((value, i) => {
    if (value !== undefined) return value;
    const version = fetched[next++] ?? "0";
    toL1(cacheKeys.version(names[i]!), version, VERSION_L1_MS);
    return version;
  });
}

export type CachedOptions<T> = {
  /** Redis lifetime, and the worst-case staleness if a write dies before bumping its version. */
  ttlSeconds: number;
  /** In-process copy, saves a Redis command on hot keys. Adds this much staleness on other instances. */
  l1Seconds?: number;
  /** Entries are keyed by these versions; bumping one invalidates every entry that lists it. */
  versions?: VersionName[];
  /** JSON loses Dates; rebuild them from a Redis hit. */
  revive?: (raw: T) => T;
};

/**
 * Read-through cache: L1 → Redis → `load`. Any cache failure falls back to `load`, so the
 * database stays the source of truth and Redis can disappear without breaking a request.
 */
export async function cached<T>(baseKey: string, options: CachedOptions<T>, load: () => Promise<T>): Promise<T> {
  if (!readThroughEnabled) return load();

  const versions = options.versions?.length ? await readVersions(options.versions) : [];
  if (!versions) return load();
  const key = versions.length ? `${baseKey}:${versions.join(".")}` : baseKey;
  const l1Ms = (options.l1Seconds ?? 0) * 1000;

  const local = fromL1<T>(key);
  if (local !== undefined) return local;

  const hit = await tryCache("get", (kv) => kv.get<T>(key), null);
  if (hit !== null) {
    const value = options.revive ? options.revive(hit) : hit;
    toL1(key, value, l1Ms);
    return value;
  }

  const value = await load();
  await tryCache("set", (kv) => kv.set(key, value, options.ttlSeconds), undefined);
  toL1(key, value, l1Ms);
  return value;
}

/**
 * Call after the write commits. A timestamp rather than INCR, so a lost or evicted counter can
 * never fall back to a number that old entries were stored under.
 */
export async function bumpVersion(...names: VersionName[]) {
  const version = Date.now().toString(36);
  for (const name of names) {
    const key = cacheKeys.version(name);
    // This instance sees its own write at once; others within VERSION_L1_MS.
    toL1(key, version, VERSION_L1_MS);
    await tryCache("bump", (kv) => kv.set(key, version), undefined);
  }
}

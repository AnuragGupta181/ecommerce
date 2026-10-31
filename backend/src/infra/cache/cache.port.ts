export type CacheDriver = "upstash" | "memory";

/**
 * The few key-value operations the app needs. Values must survive JSON: both drivers serialize,
 * so a Date comes back as a string and callers revive what they need.
 */
export interface KvStore {
  readonly driver: CacheDriver;
  get<T>(key: string): Promise<T | null>;
  mget<T>(keys: string[]): Promise<(T | null)[]>;
  /** Without a TTL the key lives until deleted; use that only for small, long-lived keys. */
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  /** The TTL applies only when the counter is created, so a fixed window never slides. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  /** SET NX: true when this call created the key (a short lock), false when it already existed. */
  setIfAbsent(key: string, value: unknown, ttlSeconds: number): Promise<boolean>;
  /** Sorted-set counter (ZINCRBY by 1); the TTL is set when the set is created. */
  zincr(key: string, member: string, ttlSeconds: number): Promise<void>;
  /** Highest-scored members of each key, in one round trip. */
  ztop(keys: string[], count: number): Promise<{ member: string; score: number }[][]>;
  ping(): Promise<void>;
}

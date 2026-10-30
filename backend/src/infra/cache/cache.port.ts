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
  ping(): Promise<void>;
}

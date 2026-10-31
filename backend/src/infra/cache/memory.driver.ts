import type { KvStore } from "./cache.port.js";

type Entry = { json: string; expiresAt: number };

const MAX_ENTRIES = 10_000;

/** Per-process store for tests and local runs without Upstash. Round-trips JSON like the real driver. */
export class MemoryKvStore implements KvStore {
  readonly driver = "memory" as const;
  private readonly entries = new Map<string, Entry>();

  private read(key: string): Entry | undefined {
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry;
  }

  private write(key: string, value: unknown, ttlSeconds?: number) {
    if (this.entries.size >= MAX_ENTRIES) this.entries.clear();
    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : Number.POSITIVE_INFINITY;
    this.entries.set(key, { json: JSON.stringify(value), expiresAt });
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.read(key);
    return entry ? (JSON.parse(entry.json) as T) : null;
  }

  async mget<T>(keys: string[]): Promise<(T | null)[]> {
    return Promise.all(keys.map((key) => this.get<T>(key)));
  }

  async set(key: string, value: unknown, ttlSeconds?: number) {
    this.write(key, value, ttlSeconds);
  }

  async del(key: string) {
    this.entries.delete(key);
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    const entry = this.read(key);
    const next = (entry ? (JSON.parse(entry.json) as number) : 0) + 1;
    this.entries.set(key, {
      json: JSON.stringify(next),
      expiresAt: entry?.expiresAt ?? Date.now() + ttlSeconds * 1000,
    });
    return next;
  }

  async setIfAbsent(key: string, value: unknown, ttlSeconds: number) {
    if (this.read(key)) return false;
    this.write(key, value, ttlSeconds);
    return true;
  }

  async zincr(key: string, member: string, ttlSeconds: number) {
    const entry = this.read(key);
    const scores = entry ? (JSON.parse(entry.json) as Record<string, number>) : {};
    scores[member] = (scores[member] ?? 0) + 1;
    this.entries.set(key, { json: JSON.stringify(scores), expiresAt: entry?.expiresAt ?? Date.now() + ttlSeconds * 1000 });
  }

  async ztop(keys: string[], count: number) {
    return keys.map((key) => {
      const entry = this.read(key);
      const scores = entry ? (JSON.parse(entry.json) as Record<string, number>) : {};
      return Object.entries(scores)
        .map(([member, score]) => ({ member, score }))
        .sort((a, b) => b.score - a.score || a.member.localeCompare(b.member))
        .slice(0, count);
    });
  }

  async ping() {}
}

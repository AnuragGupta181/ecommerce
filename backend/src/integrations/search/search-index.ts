import { env, isTest } from "../../config/env.js";
import { logger } from "../../infra/logging/logger.js";
import type { SearchIndex } from "./search-index.port.js";
import { TypesenseSearchIndex } from "./typesense.driver.js";

/** After a failure, skip the index for this long so an outage costs one timeout, not one per search. */
const BREAKER_MS = 10_000;

function createIndex(): SearchIndex | null {
  const url = env.TYPESENSE_URL;
  const key = env.TYPESENSE_API_KEY;
  // Tests inject their own index, even when a developer's .env points at a real one.
  return url && key && !isTest ? new TypesenseSearchIndex(url, key, env.SEARCH_EMBED_DIM) : null;
}

let index = createIndex();
let lastErrorAt = 0;

export const searchIndexEnabled = () => index !== null;

/**
 * Runs an index operation and never throws: on failure (or with no index configured) it returns
 * `fallback`, and callers use Postgres instead. This is what keeps Typesense optional.
 */
export async function trySearchIndex<T>(op: string, fn: (index: SearchIndex) => Promise<T>, fallback: T): Promise<T> {
  if (!index || Date.now() - lastErrorAt < BREAKER_MS) return fallback;
  try {
    return await fn(index);
  } catch (err) {
    lastErrorAt = Date.now();
    logger.warn({ err, op }, "Search index unavailable, falling back");
    return fallback;
  }
}

/** For writes that must report failure (reindex): throws instead of falling back. */
export function requireSearchIndex(): SearchIndex | null {
  return index;
}

/** Tests swap in a MemorySearchIndex, or null for "not configured". */
export function setSearchIndex(next: SearchIndex | null) {
  index = next;
  lastErrorAt = 0;
}

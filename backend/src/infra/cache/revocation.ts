import { cacheKeys } from "./cache-keys.js";
import { tryCache } from "./cache.js";

/** Outlives any access token; the user cannot refresh meanwhile, so nothing newer exists. */
const MARK_TTL_SECONDS = 24 * 60 * 60;
/** An instance re-asks Redis at most this often per user, which bounds how long a block takes to bite. */
const LOCAL_MS = 5_000;

const local = new Map<string, { revoked: boolean; until: number }>();

/**
 * Access tokens are stateless for 15 minutes. Blocking a user marks them here so admin and vendor
 * routes refuse their token at once instead of when it expires. Fail open: without Redis the
 * token simply runs out as before, and refresh already checks `isBlocked`.
 */
export async function markRevoked(userId: string) {
  local.set(userId, { revoked: true, until: Date.now() + LOCAL_MS });
  await tryCache("revoke", (kv) => kv.set(cacheKeys.revokedUser(userId), 1, MARK_TTL_SECONDS), undefined);
}

export async function clearRevoked(userId: string) {
  local.delete(userId);
  await tryCache("revoke", (kv) => kv.del(cacheKeys.revokedUser(userId)), undefined);
}

export async function isRevoked(userId: string): Promise<boolean> {
  const known = local.get(userId);
  if (known && known.until > Date.now()) return known.revoked;
  const revoked = (await tryCache("revoke", (kv) => kv.get<number>(cacheKeys.revokedUser(userId)), null)) !== null;
  if (local.size > 10_000) local.clear();
  local.set(userId, { revoked, until: Date.now() + LOCAL_MS });
  return revoked;
}

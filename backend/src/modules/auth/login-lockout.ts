import { env } from "../../config/env.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { tryCache } from "../../infra/cache/cache.js";
import { AppError } from "../../shared/errors/app-error.js";
import { hmacSha256 } from "../../shared/utils/crypto.js";

/**
 * Per-account brake on password guessing, across all IPs. The threshold is well above a forgetful
 * customer's retries so an attacker cannot cheaply lock someone out; the per-IP auth limiter does
 * the tight braking. Without Redis this check is skipped (fail open) and that limiter remains.
 */
export const LOGIN_MAX_FAILURES = 10;
const LOCKOUT_SECONDS = 15 * 60;

// Keyed hash: the Redis console never shows an email or phone number.
const lockoutKey = (account: string) => cacheKeys.loginFailures(hmacSha256(env.JWT_REFRESH_SECRET, account));

/** `account` must already be normalized (lower-case email or E.164 phone). */
export async function assertLoginAllowed(account: string) {
  const failures = await tryCache("login-lockout", (kv) => kv.get<number>(lockoutKey(account)), null);
  if (failures !== null && failures >= LOGIN_MAX_FAILURES) {
    throw new AppError("RATE_LIMITED", "Too many failed attempts. Try again in 15 minutes.");
  }
  return failures ?? 0;
}

export async function recordLoginFailure(account: string) {
  await tryCache("login-lockout", (kv) => kv.incr(lockoutKey(account), LOCKOUT_SECONDS), null);
}

export async function clearLoginFailures(account: string) {
  await tryCache("login-lockout", (kv) => kv.del(lockoutKey(account)), undefined);
}

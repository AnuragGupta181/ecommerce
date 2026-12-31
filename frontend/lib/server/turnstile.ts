/**
 * Cloudflare Turnstile check for the portal's public forms (login, shop signup, password reset). It runs in the
 * Server Action before the backend is called, so the mobile app, which talks to the API directly,
 * is not affected. Same helper as web/lib/server/turnstile.ts; fix both when one changes.
 */

export const TURNSTILE_FIELD = "cf-turnstile-response";
export const BOT_CHECK_FAILED = "Please complete the security check and try again.";
export type TurnstileAction = "login" | "signup" | "reset";

export type TurnstileConfig = { secret?: string; hostnames: Set<string> };

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
// Turnstile tokens are at most 2048 characters; anything longer is not one.
const MAX_TOKEN_LENGTH = 2048;

export function turnstileConfig(env: Record<string, string | undefined> = process.env): TurnstileConfig {
  const hostnames = (env.TURNSTILE_HOSTNAMES ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);
  return { secret: env.TURNSTILE_SECRET_KEY?.trim() || undefined, hostnames: new Set(hostnames) };
}

type SiteverifyResult = { success?: boolean; action?: string; hostname?: string };

/**
 * True when the request may go on. Without a secret (local dev, previews, e2e) the check is off.
 * With one it fails closed: a missing token, a network error or a wrong action or host all refuse.
 */
export async function verifyTurnstile(
  token: unknown,
  action: TurnstileAction,
  // Left out by the portal: behind the Cloudflare proxy we would send the proxy's IP, not the visitor's.
  ip?: string,
  config: TurnstileConfig = turnstileConfig(),
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!config.secret) return true;
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return false;
  if (config.hostnames.size === 0) return false;

  const body = new URLSearchParams({ secret: config.secret, response: token });
  if (ip) body.set("remoteip", ip);

  let result: SiteverifyResult;
  try {
    const res = await fetchImpl(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return false;
    result = (await res.json()) as SiteverifyResult;
  } catch {
    return false;
  }
  return result.success === true && result.action === action && config.hostnames.has(result.hostname ?? "");
}

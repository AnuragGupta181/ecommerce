/**
 * Rules for the browser → /api/* → backend pass-through. Pure, so they are unit tested.
 *
 * The browser never holds a token, so the pass-through is what lets client components call the
 * API. It must not become an open relay: only shopper endpoints are forwarded, endpoints that
 * mint tokens go through Server Actions instead, and writes must come from our own pages.
 */

/** First path segment of every shopper endpoint (backend src/routes.ts, customer section). */
const SHOPPER_ROOTS = new Set([
  "home",
  "geo",
  "settings",
  "categories",
  "brands",
  "products",
  "search",
  "banners",
  "coupons",
  "reviews",
  "profile",
  "addresses",
  "wishlist",
  "cart",
  "orders",
  "coins",
  "memberships",
  "notifications",
  "uploads",
  "vendors",
  "branches",
  "offers",
  "chat",
  "plans",
  "subscriptions",
  "tickets",
  "documents",
]);

/** Login, register, refresh, logout and the password reset run in Server Actions, behind Turnstile. */
const AUTH_PASSTHROUGH = new Set(["me", "password/change"]);

export const CSRF_HEADER = "x-haat-web";
/** Carries the Turnstile token of a request that needs one (see `needsBotCheck`). */
export const BOT_CHECK_HEADER = "x-haat-bot-check";

const SEGMENT = /^[A-Za-z0-9._~-]+$/;

/** The backend path for `/api/<segments>`, or null when it may not be forwarded. */
export function forwardablePath(segments: readonly string[]): string | null {
  if (segments.length === 0 || segments.some((segment) => !SEGMENT.test(segment) || segment === "." || segment === "..")) return null;
  const [root, ...rest] = segments;
  if (root === "auth") return AUTH_PASSTHROUGH.has(rest.join("/")) ? `/${segments.join("/")}` : null;
  return SHOPPER_ROOTS.has(root) ? `/${segments.join("/")}` : null;
}

const SAFE_METHODS = new Set(["GET", "HEAD"]);

/**
 * Writes must come from our own pages. Browsers attach SameSite=Lax cookies to cross-site
 * top-level form posts, so we also require a custom header (a cross-origin page cannot set one
 * without a CORS preflight we never grant) and reject cross-site fetch metadata.
 */
export function isTrustedWrite(method: string, headers: Headers, ownOrigin: string): boolean {
  if (SAFE_METHODS.has(method)) return true;
  if (headers.get(CSRF_HEADER) !== "1") return false;
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = headers.get("origin");
  return !origin || origin === ownOrigin;
}

/** Placing an order costs a shop real work, so it needs a solved Turnstile check. A new online payment endpoint belongs here too. */
export function needsBotCheck(method: string, path: string): boolean {
  return method === "POST" && path === "/orders";
}

/** Request headers the backend needs from the browser; everything else is dropped. */
export const FORWARDED_REQUEST_HEADERS = ["content-type", "accept", "idempotency-key", "accept-language"] as const;
/** Response headers worth passing back (downloads, caching hints). */
export const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-disposition", "cache-control", "retry-after"] as const;

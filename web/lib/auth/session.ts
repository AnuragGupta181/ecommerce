import { contextHeaders } from "@/lib/server/context";
import type { Session, User } from "@/lib/types";

/**
 * Cookie contract shared by proxy.ts, the /api route handler and Server Actions.
 * Tokens live only in httpOnly cookies, so browser JS never sees them.
 */
export const ACCESS_COOKIE = "haat_web_at";
export const REFRESH_COOKIE = "haat_web_rt";
/** Display-only copy of the shopper (name for the header). Authorization always comes from the token. */
export const PROFILE_COOKIE = "haat_web_user";

export const API_URL = process.env.API_URL ?? "http://localhost:4000/api/v1";

const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;
/** Refresh slightly early so a token never expires mid-request. */
const EXPIRY_SKEW_SECONDS = 30;

export type ShopperProfile = Pick<User, "name" | "email">;

type CookieOptions = { httpOnly: boolean; secure: boolean; sameSite: "lax"; path: string; maxAge: number };
type CookieWriter = {
  set(name: string, value: string, options: CookieOptions): unknown;
  delete(name: string): unknown;
};

export type TokenPayload = { sub: string; role: string; exp: number };

function base64UrlDecode(segment: string): string {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(segment.length / 4) * 4, "=");
  return new TextDecoder().decode(Uint8Array.from(atob(padded), (char) => char.charCodeAt(0)));
}

/** Reads the JWT payload without verifying it: the backend verifies every call, this only routes. */
export function decodeToken(token: string): TokenPayload | null {
  try {
    const payload: unknown = JSON.parse(base64UrlDecode(token.split(".")[1] ?? ""));
    if (!payload || typeof payload !== "object") return null;
    const { sub, role, exp } = payload as Record<string, unknown>;
    return typeof sub === "string" && typeof exp === "number" && typeof role === "string" ? { sub, role, exp } : null;
  } catch {
    return null;
  }
}

/** The store is for shoppers; admins and shop owners have the portal. */
export function isShopperToken(token: string | undefined, nowSeconds = Date.now() / 1000): token is string {
  const payload = token ? decodeToken(token) : null;
  return !!payload && payload.role === "CUSTOMER" && payload.exp - EXPIRY_SKEW_SECONDS > nowSeconds;
}

function cookieOptions(maxAge: number): CookieOptions {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge };
}

export function writeSession(store: CookieWriter, session: Session) {
  const exp = decodeToken(session.accessToken)?.exp ?? 0;
  store.set(ACCESS_COOKIE, session.accessToken, cookieOptions(Math.max(60, exp - Math.floor(Date.now() / 1000))));
  store.set(REFRESH_COOKIE, session.refreshToken, cookieOptions(REFRESH_MAX_AGE));
  writeProfile(store, { name: session.user.name, email: session.user.email });
}

/** The header greeting reads this cookie, so anything that renames the shopper rewrites it. */
export function writeProfile(store: CookieWriter, profile: ShopperProfile) {
  store.set(PROFILE_COOKIE, JSON.stringify(profile), cookieOptions(REFRESH_MAX_AGE));
}

/**
 * The display profile from a successful `PATCH /profile` response, so the header shows the new
 * name at once instead of after the next token refresh. Taken from the backend's reply, never
 * from what the browser sent.
 */
export function profileFromUpdate(method: string, path: string, status: number, body: string): ShopperProfile | null {
  if (method !== "PATCH" || path !== "/profile" || status < 200 || status >= 300) return null;
  try {
    const json: unknown = JSON.parse(body);
    const data = json && typeof json === "object" ? (json as { data?: unknown }).data : undefined;
    return parseProfile(JSON.stringify(data ?? null));
  } catch {
    return null;
  }
}

export function clearSession(store: CookieWriter) {
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  store.delete(PROFILE_COOKIE);
}

export function parseProfile(raw: string | undefined): ShopperProfile | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const { name, email } = value as Record<string, unknown>;
    return typeof name === "string" ? { name, email: typeof email === "string" ? email : "" } : null;
  } catch {
    return null;
  }
}

export type RefreshOutcome = { kind: "ok"; session: Session } | { kind: "invalid" } | { kind: "unavailable" };

async function callRefresh(refreshToken: string, ip: string | undefined): Promise<RefreshOutcome> {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      // The refresh limiter is per IP: without the shopper's IP, every web session shares one bucket.
      headers: { "Content-Type": "application/json", ...contextHeaders({ ip }) },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return { kind: "invalid" };
    if (!res.ok) return { kind: "unavailable" };
    const { data } = (await res.json()) as { data: Session };
    return data.user.role === "CUSTOMER" ? { kind: "ok", session: data } : { kind: "invalid" };
  } catch {
    return { kind: "unavailable" };
  }
}

const recentRefreshes = new Map<string, { outcome: Promise<RefreshOutcome>; until: number }>();

/**
 * Prefetches and parallel API calls arrive with the same refresh token. Refresh tokens rotate,
 * so they must share one rotation per token instead of racing (the loser would be logged out).
 */
export function refreshSession(refreshToken: string, ip?: string): Promise<RefreshOutcome> {
  const now = Date.now();
  for (const [token, entry] of recentRefreshes) if (entry.until < now) recentRefreshes.delete(token);
  const cached = recentRefreshes.get(refreshToken);
  if (cached) return cached.outcome;
  const outcome = callRefresh(refreshToken, ip);
  recentRefreshes.set(refreshToken, { outcome, until: now + 15_000 });
  return outcome;
}

export async function revokeRefreshToken(refreshToken: string) {
  await fetch(`${API_URL}/auth/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...contextHeaders({}) },
    body: JSON.stringify({ refreshToken }),
    cache: "no-store",
  }).catch(() => undefined);
}

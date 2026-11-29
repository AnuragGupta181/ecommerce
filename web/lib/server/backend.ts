import "server-only";
import { cookies, headers } from "next/headers";
import { ApiError, toApiError, type Envelope } from "@/lib/api-error";
import { ACCESS_COOKIE, API_URL } from "@/lib/auth/session";
import { LOCATION_COOKIE, locationHeaderFromCookie } from "@/lib/location";

export type Query = Record<string, string | number | boolean | null | undefined>;

export function buildUrl(path: string, query: Query | URLSearchParams = {}): URL {
  const url = new URL(`${API_URL}${path}`);
  const entries = query instanceof URLSearchParams ? query.entries() : Object.entries(query);
  for (const [key, value] of entries) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url;
}

/** The shopper's IP, as our edge saw it. Only meaningful with WEB_PROXY_SECRET set on both sides. */
export function shopperIp(source: Headers): string | undefined {
  const raw = source.get("x-vercel-forwarded-for") ?? source.get("x-forwarded-for") ?? source.get("x-real-ip");
  return raw?.split(",")[0]?.trim() || undefined;
}

/**
 * Headers every backend call carries: location (prices depend on it) and, when configured,
 * the shopper's IP so rate limits count shoppers instead of this server.
 */
export function contextHeaders(options: { token?: string; location?: string; ip?: string }): Record<string, string> {
  const result: Record<string, string> = {};
  if (options.token) result.Authorization = `Bearer ${options.token}`;
  if (options.location) result["X-Location"] = options.location;
  const secret = process.env.WEB_PROXY_SECRET;
  if (secret && options.ip) {
    result["X-Haat-Proxy-Secret"] = secret;
    result["X-Haat-Client-IP"] = options.ip;
  }
  return result;
}

async function requestContext() {
  const [jar, incoming] = await Promise.all([cookies(), headers()]);
  return contextHeaders({
    token: jar.get(ACCESS_COOKIE)?.value,
    location: locationHeaderFromCookie(jar.get(LOCATION_COOKIE)?.value),
    ip: shopperIp(incoming),
  });
}

async function send<T>(method: string, path: string, options: { query?: Query; body?: unknown; extraHeaders?: Record<string, string> } = {}): Promise<Envelope<T>> {
  const base = await requestContext();
  const init: RequestInit = { method, cache: "no-store", headers: { ...base, ...options.extraHeaders } };
  if (options.body !== undefined) {
    init.headers = { ...init.headers, "Content-Type": "application/json" };
    init.body = JSON.stringify(options.body);
  }
  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), init);
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "We can't reach the market right now. Please try again.");
  }
  if (res.status === 204) return { data: undefined as T };
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, json);
  return json as Envelope<T>;
}

/**
 * Server-side API client for Server Components and Server Actions. Sends the shopper's token
 * when there is one, so catalog pages show personal prices to members and plain ones to guests.
 */
export const backend = {
  get: async <T>(path: string, query?: Query) => (await send<T>("GET", path, { query })).data,
  page: <T>(path: string, query?: Query) => send<T[]>("GET", path, { query }),
  post: async <T>(path: string, body?: unknown, extraHeaders?: Record<string, string>) => (await send<T>("POST", path, { body, extraHeaders })).data,
  patch: async <T>(path: string, body?: unknown) => (await send<T>("PATCH", path, { body })).data,
  delete: async <T>(path: string) => (await send<T>("DELETE", path)).data,
};

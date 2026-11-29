import "server-only";
import { cookies, headers } from "next/headers";
import { ApiError, toApiError, type Envelope } from "@/lib/api-error";
import { ACCESS_COOKIE, API_URL } from "@/lib/auth/session";
import { LOCATION_COOKIE, locationHeaderFromCookie } from "@/lib/location";
import { contextHeaders, shopperIp } from "./context";

export { contextHeaders, shopperIp };

export type Query = Record<string, string | number | boolean | null | undefined>;

export function buildUrl(path: string, query: Query | URLSearchParams = {}): URL {
  const url = new URL(`${API_URL}${path}`);
  const entries = query instanceof URLSearchParams ? query.entries() : Object.entries(query);
  for (const [key, value] of entries) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url;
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

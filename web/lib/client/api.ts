"use client";

import { ApiError, toApiError, type Envelope } from "@/lib/api-error";
import { CSRF_HEADER } from "@/lib/server/forward-rules";

type Query = Record<string, string | number | boolean | null | undefined>;
type Options = { method?: string; query?: Query; body?: unknown; headers?: Record<string, string> };

function buildPath(path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const search = params.toString();
  return `/api${path}${search ? `?${search}` : ""}`;
}

/** Fires when the server says the session is gone, so the UI can send the shopper to login. */
export const SESSION_EXPIRED_EVENT = "haat:session-expired";

async function send<T>(path: string, options: Options = {}): Promise<Envelope<T>> {
  const method = options.method ?? "GET";
  let res: Response;
  try {
    res = await fetch(buildPath(path, options.query), {
      method,
      credentials: "same-origin",
      headers: {
        // A form sets its own multipart boundary.
        ...(options.body !== undefined && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(method === "GET" ? {} : { [CSRF_HEADER]: "1" }),
        ...options.headers,
      },
      body: options.body === undefined || options.body instanceof FormData ? options.body : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "We can't reach the market right now. Check your connection.");
  }
  if (res.status === 204) return { data: undefined as T };
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw toApiError(res.status, json);
  }
  return json as Envelope<T>;
}

/** Browser API client. Same envelope as the server one; calls go through our /api pass-through. */
export const api = {
  get: async <T>(path: string, query?: Query) => (await send<T>(path, { query })).data,
  page: <T>(path: string, query?: Query) => send<T[]>(path, { query }),
  post: async <T>(path: string, body?: unknown, headers?: Record<string, string>) => (await send<T>(path, { method: "POST", body, headers })).data,
  patch: async <T>(path: string, body?: unknown) => (await send<T>(path, { method: "PATCH", body })).data,
  put: async <T>(path: string, body?: unknown) => (await send<T>(path, { method: "PUT", body })).data,
  delete: async <T>(path: string) => (await send<T>(path, { method: "DELETE" })).data,
};

/**
 * Headers every backend call carries. Plain functions (no `server-only`) so proxy.ts, the /api
 * pass-through, Server Actions and the session refresh all build them the same way.
 */

/** The shopper's IP, as our edge saw it. Only meaningful with WEB_PROXY_SECRET set on both sides. */
export function shopperIp(source: Headers): string | undefined {
  const raw = source.get("x-vercel-forwarded-for") ?? source.get("x-forwarded-for") ?? source.get("x-real-ip");
  return raw?.split(",")[0]?.trim() || undefined;
}

/**
 * Location (prices depend on it) and, when configured, the shopper's IP so the backend's rate
 * limits count shoppers instead of this server.
 */
export function contextHeaders(options: { token?: string; location?: string; ip?: string }): Record<string, string> {
  const result: Record<string, string> = {};
  // The staging API sits behind Vercel login; this lets our own server through. Unset everywhere else.
  const bypass = process.env.API_BYPASS_SECRET;
  if (bypass) result["x-vercel-protection-bypass"] = bypass;
  if (options.token) result.Authorization = `Bearer ${options.token}`;
  if (options.location) result["X-Location"] = options.location;
  const secret = process.env.WEB_PROXY_SECRET;
  if (secret && options.ip) {
    result["X-Haat-Proxy-Secret"] = secret;
    result["X-Haat-Client-IP"] = options.ip;
  }
  return result;
}

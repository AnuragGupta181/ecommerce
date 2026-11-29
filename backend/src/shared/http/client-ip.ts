import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { env } from "../../config/env.js";

/** Set by our own server-side frontends (the customer web store) that call the API on a shopper's behalf. */
export const PROXY_SECRET_HEADER = "x-haat-proxy-secret";
export const PROXIED_CLIENT_IP_HEADER = "x-haat-client-ip";

type Headers = Request["headers"];
type IpSource = { headers: Headers; ip?: string };
type IpOptions = { vercel: boolean; proxySecret?: string };

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.split(",")[0]?.trim() || undefined;
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Every shopper on the web store reaches the API from the store's server, so without this
 * they would all share one rate-limit bucket. The store forwards the shopper's IP, and we
 * believe it only alongside the shared secret: anyone else sending the header is ignored.
 */
function proxiedIp(headers: Headers, proxySecret: string | undefined): string | undefined {
  if (!proxySecret) return undefined;
  const given = firstHeaderValue(headers[PROXY_SECRET_HEADER]);
  if (!given || !sameSecret(given, proxySecret)) return undefined;
  return firstHeaderValue(headers[PROXIED_CLIENT_IP_HEADER]);
}

/** Pure form of `clientIp`, so the trust rules are unit tested without a live request. */
export function resolveClientIp(source: IpSource, options: IpOptions): string {
  const forwarded = proxiedIp(source.headers, options.proxySecret);
  if (forwarded) return forwarded;
  if (options.vercel) {
    const edgeIp = firstHeaderValue(source.headers["x-vercel-forwarded-for"]) ?? firstHeaderValue(source.headers["x-real-ip"]);
    if (edgeIp) return edgeIp;
  }
  return source.ip ?? "unknown";
}

/**
 * The caller's IP for rate limits. On Vercel the edge sets `x-vercel-forwarded-for` itself, so a
 * client cannot spoof it; elsewhere `req.ip` honours `trust proxy` (one hop, bootstrap/security.ts).
 */
export function clientIp(req: Request): string {
  return resolveClientIp(req, { vercel: env.VERCEL, proxySecret: env.WEB_PROXY_SECRET });
}

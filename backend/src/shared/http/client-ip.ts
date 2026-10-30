import type { Request } from "express";
import { env } from "../../config/env.js";

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.split(",")[0]?.trim() || undefined;
}

/**
 * The caller's IP for rate limits. On Vercel the edge sets `x-vercel-forwarded-for` itself, so a
 * client cannot spoof it; elsewhere `req.ip` honours `trust proxy` (one hop, bootstrap/security.ts).
 */
export function clientIp(req: Request): string {
  if (env.VERCEL) {
    const edgeIp = firstHeaderValue(req.headers["x-vercel-forwarded-for"]) ?? firstHeaderValue(req.headers["x-real-ip"]);
    if (edgeIp) return edgeIp;
  }
  return req.ip ?? "unknown";
}

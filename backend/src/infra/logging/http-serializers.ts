import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Headers worth keeping in request logs. An allow list, not a redact list: hosting platforms add
 * credential headers of their own (Vercel sends an OIDC token and signatures), and a new one must
 * stay out of the logs without anyone having to notice it first.
 */
const LOGGED_REQUEST_HEADERS = ["host", "user-agent", "content-type", "content-length", "x-vercel-id"] as const;
const LOGGED_RESPONSE_HEADERS = ["content-type", "content-length"] as const;

/** Rider links carry their only credential in the path. */
const RIDER_TOKEN = /(\/rider-schedule\/)[^/?#]+/;

export function hideUrlSecrets(url: string) {
  return url.replace(RIDER_TOKEN, "$1[redacted]");
}

type LoggedRequest = IncomingMessage & { id?: unknown; originalUrl?: string };

/** `query` and `params` are left out: the URL already shows them, and params would repeat a rider token. */
export function serializeRequest(req: LoggedRequest) {
  const url = req.originalUrl ?? req.url;
  return {
    id: req.id,
    method: req.method,
    url: url && hideUrlSecrets(url),
    headers: Object.fromEntries(
      LOGGED_REQUEST_HEADERS.filter((name) => req.headers[name] !== undefined).map((name) => [name, req.headers[name]]),
    ),
  };
}

export function serializeResponse(res: ServerResponse) {
  return {
    statusCode: res.headersSent ? res.statusCode : null,
    headers: Object.fromEntries(
      LOGGED_RESPONSE_HEADERS.filter((name) => res.hasHeader(name)).map((name) => [name, res.getHeader(name)]),
    ),
  };
}

import type { IncomingMessage } from "node:http";

/** Paths whose signature covers the exact bytes received. Only these keep a second copy of the body. */
const SIGNED_PATHS = ["/api/v1/payments/razorpay/webhook"];

const bodies = new WeakMap<IncomingMessage, Buffer>();

/** `verify` hook for express.json(). */
export function keepRawBody(req: IncomingMessage, _res: unknown, body: Buffer) {
  if (SIGNED_PATHS.includes(req.url?.split("?")[0] ?? "")) bodies.set(req, body);
}

export const rawBodyOf = (req: IncomingMessage) => bodies.get(req);

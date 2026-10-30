import cors from "cors";
import type { Express, RequestHandler } from "express";
import _helmet, { type HelmetOptions } from "helmet";
import { env } from "../config/env.js";

type HelmetFn = (options?: Readonly<HelmetOptions>) => RequestHandler;
const helmet: HelmetFn = (_helmet as unknown as { default?: HelmetFn }).default ?? (_helmet as unknown as HelmetFn);

/** Hardening that must run before any route: headers, proxy trust and CORS. */
export function applySecurity(app: Express) {
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      // Native mobile requests carry no Origin header; browsers are restricted to the allow-list.
      origin: (origin, callback) => callback(null, !origin || env.CORS_ORIGINS.includes(origin)),
      credentials: true,
      // Bearer and X-Location headers force a preflight on every call; let browsers reuse it (Chrome caps at 2 h).
      maxAge: 7200,
    }),
  );
}

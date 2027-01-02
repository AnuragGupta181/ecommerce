import compression from "compression";
import express, { type Express } from "express";
import path from "node:path";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import { env, isTest } from "../config/env.js";
import { serializeRequest, serializeResponse } from "../infra/logging/http-serializers.js";
import { logger } from "../infra/logging/logger.js";
import { keepRawBody } from "../shared/http/raw-body.js";

/** One line per request, health checks aside. Exported so a test can check what reaches the log. */
export function requestLogger(target: Logger) {
  return pinoHttp({
    logger: target,
    autoLogging: { ignore: (req) => req.url === "/api/v1/health" },
    // Hand our serializers the raw request, not pino's copy that already holds every header.
    wrapSerializers: false,
    serializers: { req: serializeRequest, res: serializeResponse },
  });
}

/** Compression, body parsing, request logging and static uploads. Runs after security, before routes. */
export function applyHttpDefaults(app: Express) {
  app.use(compression());
  app.use(express.json({ limit: "1mb", verify: keepRawBody }));
  if (!isTest) app.use(requestLogger(logger));

  app.use("/uploads", express.static(path.resolve(env.UPLOAD_DIR), { maxAge: "7d", immutable: true }));
}

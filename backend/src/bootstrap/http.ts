import compression from "compression";
import express, { type Express } from "express";
import path from "node:path";
import { pinoHttp } from "pino-http";
import { env, isTest } from "../config/env.js";
import { logger } from "../infra/logging/logger.js";

/** Compression, body parsing, request logging and static uploads. Runs after security, before routes. */
export function applyHttpDefaults(app: Express) {
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  if (!isTest) app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === "/api/v1/health" } }));

  app.use("/uploads", express.static(path.resolve(env.UPLOAD_DIR), { maxAge: "7d", immutable: true }));
}

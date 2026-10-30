import express, { type Express } from "express";
import { applyHttpDefaults } from "./bootstrap/http.js";
import { applySecurity } from "./bootstrap/security.js";
import { apiRouter } from "./routes.js";
import { errorHandler, notFoundHandler } from "./shared/middleware/error-handler.js";
import { apiLimiter } from "./shared/middleware/rate-limit.js";

export function createApp(): Express {
  const app = express();

  applySecurity(app);
  applyHttpDefaults(app);

  app.use("/api/v1", apiLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

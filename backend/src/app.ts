import express, { type Express } from "express";
import { applyHttpDefaults } from "./bootstrap/http.js";
import { applySecurity } from "./bootstrap/security.js";
import { aiConfig } from "./integrations/ai/ai-config.js";
import { apiRouter } from "./routes.js";
import { errorHandler, notFoundHandler } from "./shared/middleware/error-handler.js";
import { apiLimiter } from "./shared/middleware/rate-limit.js";
// Declares `req.auth`. Vercel compiles only what api/index.ts reaches, so a file nobody imports is missed.
import type {} from "./shared/types/express.js";

export function createApp(): Express {
  // AI provider env names are dynamic (GROQ_*, OPENROUTER_*), so env.ts cannot check them; fail at boot instead of on the first product save.
  aiConfig();
  const app = express();

  applySecurity(app);
  applyHttpDefaults(app);

  app.use("/api/v1", apiLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

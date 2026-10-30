import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { logger } from "../infra/logging/logger.js";
import { startScheduler } from "../modules/cron/scheduler.js";
import { registerShutdown } from "./shutdown.js";

/** Process startup, in order: HTTP server, optional in-process scheduler, shutdown hooks. */
export function startServer() {
  const server = createApp().listen(env.PORT, () => {
    logger.info(`Haat API listening on http://localhost:${env.PORT}/api/v1`);
  });

  // Serverless hosts trigger /cron/daily externally; a long-running server can run it itself.
  if (env.ENABLE_SCHEDULER) startScheduler();

  registerShutdown(server);
  return server;
}

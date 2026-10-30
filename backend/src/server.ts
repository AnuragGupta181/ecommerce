import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./infra/logging/logger.js";
import { pool, prisma } from "./infra/db/prisma.js";
import { startScheduler } from "./modules/cron/scheduler.js";
import { flushNotifications } from "./integrations/notify/index.js";

const server = createApp().listen(env.PORT, () => {
  logger.info(`Haat API listening on http://localhost:${env.PORT}/api/v1`);
});

// Serverless hosts trigger /cron/daily externally; a long-running server can run it itself.
if (env.ENABLE_SCHEDULER) startScheduler();

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down");
  server.close(async () => {
    await flushNotifications();
    await prisma.$disconnect();
    // The pool is ours (infra/db/prisma.ts), so Prisma does not close it.
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => logger.error({ err: reason }, "Unhandled promise rejection"));

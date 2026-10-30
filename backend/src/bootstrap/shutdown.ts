import type { Server } from "node:http";
import { pool, prisma } from "../infra/db/prisma.js";
import { logger } from "../infra/logging/logger.js";
import { flushNotifications } from "../integrations/notify/index.js";

/** Graceful stop: drain requests, flush background notifications, then close the database. */
export function registerShutdown(server: Server) {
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
}

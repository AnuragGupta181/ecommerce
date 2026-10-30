import { logger } from "../../infra/logging/logger.js";
import { minutesOfDayIST } from "../branches/shop-status.js";
import { todayIST } from "../pricing/subscription.js";
import { runDaily } from "./daily.service.js";
import { sweepPickups } from "../orders/pickup.service.js";

const RUN_AT_MINUTE_IST = 18 * 60;
const CHECK_EVERY_MS = 60_000;
const PICKUP_SWEEP_EVERY = 10;

/**
 * For long-running servers (Render, EC2): runs the daily job once per IST day at 18:00.
 * Serverless hosts use the /cron/daily endpoint instead. Several instances may run this; the
 * CronRun claim in runDaily lets only one of them do the work.
 */
export function startScheduler() {
  let lastRunDay: string | null = null;
  let ticks = 0;
  const tick = async () => {
    const now = new Date();
    ticks += 1;
    if (ticks % PICKUP_SWEEP_EVERY === 0) {
      await sweepPickups(now).catch((error: unknown) => logger.error({ err: error }, "Pickup sweep failed"));
    }
    const day = todayIST(now);
    if (lastRunDay === day || minutesOfDayIST(now) < RUN_AT_MINUTE_IST) return;
    lastRunDay = day;
    try {
      logger.info({ result: await runDaily(now) }, "Daily job finished");
    } catch (error) {
      lastRunDay = null;
      logger.error({ err: error }, "Daily job failed; will retry");
    }
  };
  const timer = setInterval(() => void tick(), CHECK_EVERY_MS);
  timer.unref();
  logger.info("In-process scheduler started (daily job at 18:00 IST)");
  return () => clearInterval(timer);
}

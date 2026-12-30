import { logger } from "../logging/logger.js";
import { pool } from "./prisma.js";

const REUSE_MS = 30_000;
/** A failure is rechecked sooner, so recovery shows up quickly. */
const REUSE_FAILURE_MS = 5_000;
const TIMEOUT_MS = 5_000;

type Probe = () => Promise<unknown>;

/** Builds the check around any probe, so timeouts and reuse are unit tested without a database. */
export function createDatabaseCheck(probe: Probe, timeoutMs = TIMEOUT_MS) {
  let last: { up: boolean; at: number } | undefined;
  let running: Promise<boolean> | undefined;

  async function run(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Database health check timed out")), timeoutMs);
    });
    let up = true;
    try {
      await Promise.race([probe(), deadline]);
    } catch (error) {
      up = false;
      logger.error({ err: error }, "Database health check failed");
    } finally {
      clearTimeout(timer);
    }
    last = { up, at: Date.now() };
    return up;
  }

  return function databaseUp(): Promise<boolean> {
    if (last && Date.now() - last.at < (last.up ? REUSE_MS : REUSE_FAILURE_MS)) return Promise.resolve(last.up);
    // Simultaneous probes share one query.
    running ??= run().finally(() => {
      running = undefined;
    });
    return running;
  };
}

export const databaseUp = createDatabaseCheck(() => pool.query("SELECT 1"));

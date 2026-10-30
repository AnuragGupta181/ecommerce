import type { CronRun, Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infra/db/prisma.js";

/**
 * Longer than the job ever takes, so a slow run is not claimed twice; short enough that a crashed
 * run is retried the same evening.
 */
const LEASE_MS = 15 * 60 * 1000;

/**
 * Claims today's run of `job`, or returns null when it is already done or another instance holds a
 * live lease. A FAILED run, or a RUNNING one whose lease ran out (crashed), can be claimed again.
 * The unique (job, runDate) row makes this safe across Vercel retries and several servers.
 */
export async function claimRun(job: string, runDate: string, now = new Date()): Promise<CronRun | null> {
  const leaseUntil = new Date(now.getTime() + LEASE_MS);
  const existing = await prisma.cronRun.findUnique({ where: { job_runDate: { job, runDate } } });
  if (!existing) {
    try {
      return await prisma.cronRun.create({ data: { job, runDate, leaseUntil, startedAt: now } });
    } catch {
      // Another instance created it between our read and write; fall through to the takeover rule.
    }
  }
  const { count } = await prisma.cronRun.updateMany({
    where: { job, runDate, OR: [{ status: "FAILED" }, { status: "RUNNING", leaseUntil: { lt: now } }] },
    data: { status: "RUNNING", leaseUntil, startedAt: now, error: null },
  });
  return count === 1 ? prisma.cronRun.findUnique({ where: { job_runDate: { job, runDate } } }) : null;
}

/** Runs one part unless an earlier attempt of this run already finished it. */
export async function runStep<T>(run: CronRun, step: string, work: () => Promise<T>): Promise<T | "done earlier"> {
  if (run.steps.includes(step)) return "done earlier";
  const result = await work();
  await prisma.cronRun.update({ where: { id: run.id }, data: { steps: { push: step } } });
  return result;
}

export async function finishRun(run: CronRun, result: Prisma.InputJsonValue) {
  await prisma.cronRun.update({ where: { id: run.id }, data: { status: "DONE", result, finishedAt: new Date() } });
}

export async function failRun(run: CronRun, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  await prisma.cronRun.update({ where: { id: run.id }, data: { status: "FAILED", error: message.slice(0, 500), finishedAt: new Date() } });
}

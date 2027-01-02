import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { claimRun, failRun } from "../../src/modules/cron/cron-run.js";
import { runDaily } from "../../src/modules/cron/daily.service.js";

afterAll(() => prisma.$disconnect());

describe("daily cron", () => {
  it("runs once per IST day, even when triggered in parallel", async () => {
    const at = new Date("2030-01-01T13:00:00Z");
    const results = await Promise.all([runDaily(at), runDaily(at), runDaily(at)]);
    expect(results.filter((result) => "skipped" in result)).toHaveLength(2);

    const run = await prisma.cronRun.findUniqueOrThrow({ where: { job_runDate: { job: "daily", runDate: "2030-01-01" } } });
    expect(run.status).toBe("DONE");
    expect(run.steps).toEqual(["reminders", "stockWarnings", "instalmentReminders", "completed", "expiredBatches", "expiryAlerts", "payments", "pickups", "memberships", "customerStats", "searchTags", "searchIndex", "searchTerms"]);
    expect("skipped" in (await runDaily(at))).toBe(true);
  });

  it("lets a failed or crashed run be claimed again, but not a live one", async () => {
    const now = new Date("2030-02-01T13:00:00Z");
    const run = await claimRun("test-job", "2030-02-01", now);
    expect(run).not.toBeNull();
    expect(await claimRun("test-job", "2030-02-01", now)).toBeNull();

    // Lease ran out without finishing: treated as crashed.
    expect(await claimRun("test-job", "2030-02-01", new Date(now.getTime() + 16 * 60 * 1000))).not.toBeNull();

    await failRun(run!, new Error("boom"));
    expect(await claimRun("test-job", "2030-02-01", now)).not.toBeNull();
  });
});

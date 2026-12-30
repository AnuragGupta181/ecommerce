import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabaseCheck } from "../../src/infra/db/db-health.js";

describe("createDatabaseCheck", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shares one query between simultaneous probes and reuses a good result for 30 s", async () => {
    const probe = vi.fn(() => Promise.resolve());
    const check = createDatabaseCheck(probe);
    expect(await Promise.all([check(), check()])).toEqual([true, true]);
    await vi.advanceTimersByTimeAsync(29_000);
    expect(await check()).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_000);
    await check();
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("reports a failure, then notices recovery after 5 s", async () => {
    const probe = vi.fn<() => Promise<unknown>>().mockRejectedValueOnce(new Error("quota exceeded")).mockResolvedValue(undefined);
    const check = createDatabaseCheck(probe);
    expect(await check()).toBe(false);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await check()).toBe(true);
  });

  it("reports down when the database never answers", async () => {
    const check = createDatabaseCheck(() => new Promise(() => undefined), 1_000);
    const result = check();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await result).toBe(false);
  });
});

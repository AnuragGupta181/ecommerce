import { describe, expect, it } from "vitest";
import { isExpiredOn, outstandingByBatch, planReturn, planTake, type SellableBatch } from "../../src/modules/branch-stock/fefo.js";

const TODAY = "2026-11-01";
const batch = (id: string, qtyLeft: number, expiryDate: string | null, receivedAt = "2026-10-01"): SellableBatch => ({
  id,
  qtyLeft,
  expiryDate,
  receivedAt: new Date(`${receivedAt}T00:00:00Z`),
});

describe("isExpiredOn", () => {
  it("keeps goods sellable through their expiry day", () => {
    expect(isExpiredOn("2026-11-01", TODAY)).toBe(false);
    expect(isExpiredOn("2026-10-31", TODAY)).toBe(true);
    expect(isExpiredOn(null, TODAY)).toBe(false);
  });
});

describe("planTake", () => {
  it("sells the batch that expires first", () => {
    const batches = [batch("late", 10, "2027-01-01"), batch("soon", 10, "2026-12-01")];
    expect(planTake(batches, 4, TODAY)).toEqual([{ batchId: "soon", quantity: 4 }]);
  });

  it("splits a sale across batches when the first runs out", () => {
    const batches = [batch("new", 20, "2027-01-01"), batch("old", 2, "2026-12-01")];
    expect(planTake(batches, 5, TODAY)).toEqual([
      { batchId: "old", quantity: 2 },
      { batchId: "new", quantity: 3 },
    ]);
  });

  it("puts goods without an expiry last, oldest delivery first", () => {
    const batches = [batch("none-new", 5, null, "2026-10-20"), batch("none-old", 5, null, "2026-10-01"), batch("dated", 1, "2027-06-01")];
    expect(planTake(batches, 4, TODAY)).toEqual([
      { batchId: "dated", quantity: 1 },
      { batchId: "none-old", quantity: 3 },
    ]);
  });

  it("never sells a batch past its expiry", () => {
    const batches = [batch("expired", 10, "2026-10-31"), batch("fresh", 3, "2027-01-01")];
    expect(planTake(batches, 3, TODAY)).toEqual([{ batchId: "fresh", quantity: 3 }]);
    expect(planTake(batches, 4, TODAY)).toBeNull();
  });

  it("returns null when the batches cannot cover the sale", () => {
    expect(planTake([batch("a", 2, null)], 3, TODAY)).toBeNull();
    expect(planTake([], 1, TODAY)).toBeNull();
  });
});

describe("returns", () => {
  it("owes back only what is still out per batch", () => {
    const owed = outstandingByBatch([
      { batchId: "old", batchDelta: -2 },
      { batchId: "new", batchDelta: -3 },
      { batchId: "new", batchDelta: 1 },
    ]);
    expect(owed).toEqual([
      { batchId: "old", quantity: 2 },
      { batchId: "new", quantity: 2 },
    ]);
  });

  it("drops batches already fully returned", () => {
    expect(outstandingByBatch([{ batchId: "a", batchDelta: -2 }, { batchId: "a", batchDelta: 2 }])).toEqual([]);
  });

  it("returns units to their own batches and reports any surplus", () => {
    const owed = [
      { batchId: "old", quantity: 2 },
      { batchId: "new", quantity: 3 },
    ];
    expect(planReturn(owed, 4)).toEqual({ puts: [{ batchId: "old", quantity: 2 }, { batchId: "new", quantity: 2 }], rest: 0 });
    expect(planReturn(owed, 6)).toEqual({ puts: [{ batchId: "old", quantity: 2 }, { batchId: "new", quantity: 3 }], rest: 1 });
    expect(planReturn([], 2)).toEqual({ puts: [], rest: 2 });
  });
});

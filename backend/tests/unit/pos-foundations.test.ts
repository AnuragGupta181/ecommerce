import { describe, expect, it } from "vitest";
import { batchCostTotal, unitCost } from "../../src/modules/branch-stock/fefo.js";
import { billPrefixOf, financialYear } from "../../src/modules/documents/numbering.js";
import { amountFor, gstSplit } from "../../src/modules/pricing/pricing.js";

describe("loose goods", () => {
  it("prices grams at a per-kg rate, in paise", () => {
    expect(amountFor(80_000, 750, "WEIGHT")).toBe(60_000);
    expect(amountFor(80_000, 333, "WEIGHT")).toBe(26_640);
    expect(amountFor(12_345, 1, "WEIGHT")).toBe(12);
    expect(amountFor(4_500, 3)).toBe(13_500);
  });

  it("costs loose stock per kg and shows cost per kg", () => {
    const total = batchCostTotal([{ quantity: 500, costPrice: 60_000 }, { quantity: 250, costPrice: 64_000 }], "WEIGHT");
    expect(total).toBe(30_000 + 16_000);
    expect(unitCost(total, 750, "WEIGHT")).toBe(61_333);
    expect(unitCost(9_000, 3)).toBe(3_000);
  });
});

describe("GST on inclusive prices", () => {
  it("backs the taxable value out of the price and halves the tax into CGST and SGST", () => {
    expect(gstSplit(10_500, 500)).toEqual({ taxable: 10_000, tax: 500, cgst: 250, sgst: 250 });
    expect(gstSplit(11_800, 1_800)).toEqual({ taxable: 10_000, tax: 1_800, cgst: 900, sgst: 900 });
    expect(gstSplit(10_000, 0)).toEqual({ taxable: 10_000, tax: 0, cgst: 0, sgst: 0 });
  });

  it("puts an odd paisa on SGST so the parts always add up", () => {
    const split = gstSplit(999, 500);
    expect(split.taxable + split.cgst + split.sgst).toBe(999);
    expect(split.sgst - split.cgst).toBeLessThanOrEqual(1);
  });
});

describe("bill numbers", () => {
  it("uses the Indian financial year in IST", () => {
    expect(financialYear(new Date("2026-04-01T00:00:00+05:30"))).toBe("2026-27");
    expect(financialYear(new Date("2026-03-31T23:59:00+05:30"))).toBe("2025-26");
    expect(financialYear(new Date("2027-01-15T10:00:00Z"))).toBe("2026-27");
  });

  it("falls back to the slug for the prefix", () => {
    expect(billPrefixOf({ slug: "sharma-store-1a", billPrefix: null })).toBe("SHARMASTOR");
    expect(billPrefixOf({ slug: "x", billPrefix: "SHR" })).toBe("SHR");
  });
});

describe("coins at the counter", () => {
  it("caps coins by percent of the bill, per bill and by balance", async () => {
    const { counterCoinsRedeemable } = await import("../../src/modules/pricing/pricing.js");
    expect(counterCoinsRedeemable({ total: 50_000, balance: 500, maxPercent: 20, maxPerBill: 200 })).toBe(100);
    expect(counterCoinsRedeemable({ total: 500_000, balance: 500, maxPercent: 20, maxPerBill: 200 })).toBe(200);
    expect(counterCoinsRedeemable({ total: 500_000, balance: 30, maxPercent: 20, maxPerBill: 200 })).toBe(30);
  });

  it("earns on money paid, within the daily cap", async () => {
    const { counterCoinsEarned } = await import("../../src/modules/pricing/pricing.js");
    expect(counterCoinsEarned({ paidInMoney: 45_000, earnPer100: 2, earnedToday: 0, dailyCap: 100 })).toBe(8);
    expect(counterCoinsEarned({ paidInMoney: 900_000, earnPer100: 2, earnedToday: 90, dailyCap: 100 })).toBe(10);
    expect(counterCoinsEarned({ paidInMoney: 900_000, earnPer100: 2, earnedToday: 120, dailyCap: 100 })).toBe(0);
  });

  it("pays coins used at the counter back to the shop", async () => {
    const { settle } = await import("../../src/modules/payouts/settlement.js");
    const result = settle([], [], 1000, [{ coinsUsed: 40 }, { coinsUsed: 10 }]);
    expect(result).toMatchObject({ coinCredit: 5_000, counterSaleCount: 2, netAmount: 5_000 });
  });
});

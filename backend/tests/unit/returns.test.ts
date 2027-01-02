import { describe, expect, it } from "vitest";
import { provenFreshUntil, refusal, resolveRule } from "../../src/modules/returns/return-policy.js";
import { lineShare, refundFor, type OrderMoney } from "../../src/modules/returns/return-refund.js";
import { settle } from "../../src/modules/payouts/settlement.js";

const store = { policy: "REFUND", hours: 48 } as const;
const grocery = { returnPolicy: "NONE", returnHours: 24 } as const;
const none = { returnPolicy: null, returnHours: null };

describe("which return rule counts", () => {
  it("takes the product's, then the sub-category's, the parent's, then the store's", () => {
    expect(resolveRule([], [none, none, null], store)).toEqual(store);
    expect(resolveRule([], [none, none, grocery], store)).toEqual({ policy: "NONE", hours: 24 });
    // Daily Essentials sits in Grocery: same policy, its own longer limit.
    expect(resolveRule([], [none, { returnPolicy: null, returnHours: 48 }, grocery], store)).toEqual({ policy: "NONE", hours: 48 });
    expect(resolveRule([], [{ returnPolicy: "REPLACE", returnHours: null }, none, grocery], store)).toEqual({ policy: "REPLACE", hours: 24 });
  });

  it("lets the shop's own rule win, but never with less time than the admin gives", () => {
    const admin = [{ returnPolicy: "REFUND", returnHours: 48 } as const, none, grocery];
    expect(resolveRule([undefined, { policy: "NONE", hours: null }], admin, store)).toEqual({ policy: "NONE", hours: 48 });
    expect(resolveRule([{ policy: "REPLACE", hours: 72 }, { policy: "NONE", hours: null }], admin, store)).toEqual({ policy: "REPLACE", hours: 72 });
    expect(resolveRule([{ policy: "REFUND", hours: 12 }], admin, store).hours).toBe(48);
  });
});

describe("what a rule allows", () => {
  it("always takes back faulty goods", () => {
    for (const reason of ["DAMAGED", "EXPIRED", "WRONG_ITEM"] as const) expect(refusal("NONE", reason, "REFUND")).toBeNull();
  });
  it("limits a change of mind to the policy", () => {
    expect(refusal("NONE", "CHANGED_MIND", "REPLACEMENT")).toContain("only if damaged");
    expect(refusal("REPLACE", "CHANGED_MIND", "REFUND")).toContain("exchanged");
    expect(refusal("REPLACE", "CHANGED_MIND", "REPLACEMENT")).toBeNull();
    expect(refusal("REFUND", "CHANGED_MIND", "REFUND")).toBeNull();
  });
});

describe("expiry on record", () => {
  it("proves freshness only when every batch has a date not passed on the delivery day", () => {
    expect(provenFreshUntil(["2027-01-05", "2027-01-03"], "2027-01-03")).toBe("2027-01-03");
    expect(provenFreshUntil(["2027-01-05", "2027-01-02"], "2027-01-03")).toBeNull();
    expect(provenFreshUntil(["2027-01-05", null], "2027-01-03")).toBeNull();
    expect(provenFreshUntil([], "2027-01-03")).toBeNull();
  });
});

describe("refund of a part of an order", () => {
  const order: OrderMoney = { itemsTotal: 100_000, couponDiscount: 10_000, coinsUsed: 100, deliveryFee: 3_000, payable: 83_000, membershipUsed: 20_000, coinsEarned: 33, commissionAmount: 10_000 };

  it("gives back the share really paid, and the delivery fee only with the last goods", () => {
    const part = refundFor(order, 0, 20_000);
    // Rs 200 of Rs 1,000 goods: Rs 160 after coupon and coins, of which 20/83 came from the membership.
    expect(part).toMatchObject({ goodsAmount: 20_000, deliveryFee: 0, membershipBack: 3_855, refundAmount: 12_145, coinsBack: 20, commissionBack: 2_000 });
    expect(refundFor(order, 20_000, 80_000).deliveryFee).toBe(3_000);
  });

  it("adds up to exactly what was paid, however the goods come back", () => {
    for (const parts of [[100_000], [33_333, 33_333, 33_334], [1, 1, 99_998], [49_999, 50_001]]) {
      let done = 0;
      const sum = { refundAmount: 0, membershipBack: 0, coinsBack: 0, coinsToReverse: 0, commissionBack: 0, payoutAdjustment: 0 };
      for (const goods of parts) {
        const refund = refundFor(order, done, goods);
        expect(refund.refundAmount).toBeGreaterThanOrEqual(0);
        for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += refund[key];
        done += goods;
      }
      expect(sum).toEqual({ refundAmount: 63_000, membershipBack: 20_000, coinsBack: 100, coinsToReverse: 33, commissionBack: 10_000, payoutAdjustment: -10_000 });
    }
  });

  it("leaves nothing to settle for an order that came back whole", () => {
    const sale = { ...order, vendorEarning: 100_000 - 10_000 + 3_000 };
    expect(settle([sale], [], 1000).netAmount).toBe(10_000);
    expect(settle([sale], [], 1000, [], [refundFor(order, 0, 100_000)]).netAmount).toBe(0);
  });

  it("asks a shop for commission only on goods it really sold", () => {
    const cash: OrderMoney = { ...order, couponDiscount: 0, coinsUsed: 0, deliveryFee: 0, payable: 100_000, membershipUsed: 0 };
    const sale = { ...cash, vendorEarning: 90_000 };
    expect(settle([sale], [], 1000, [], [refundFor(cash, 0, 20_000)]).netAmount).toBe(-8_000);
  });

  it("splits a line's GST without losing a paisa", () => {
    const line = { quantity: 3, taxable: 1_000, tax: 50 };
    const parts = [lineShare(line, 0, 1), lineShare(line, 1, 1), lineShare(line, 2, 1)];
    expect(parts.reduce((sum, part) => sum + part.taxable, 0)).toBe(1_000);
    expect(parts.reduce((sum, part) => sum + part.tax, 0)).toBe(50);
  });
});

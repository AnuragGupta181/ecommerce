import { describe, expect, it } from "vitest";
import { returnAmount, shiftExpected } from "../../src/modules/counter-sales/counter-math.js";

describe("shift closing", () => {
  it("expects opening cash plus cash takings less cash refunds", () => {
    const result = shiftExpected({
      openingCash: 50_000,
      payments: [
        { mode: "CASH", amount: 30_000 },
        { mode: "UPI", amount: 45_000 },
        { mode: "COINS", amount: 2_000 },
        { mode: "CASH", amount: 10_000 },
      ],
      refunds: [
        { mode: "CASH", amount: 5_000 },
        { mode: "EXCHANGE", amount: 3_000 },
      ],
      pickups: [{ mode: "CASH", amount: 12_000 }],
    });
    expect(result).toEqual({ cash: 52_000, upi: 45_000, coins: 2_000, other: 0, membership: 0, membershipDeposits: 0, refundsCash: 5_000, refundsOther: 3_000, expectedCash: 97_000 });
  });
});

describe("counter returns", () => {
  const line = { quantity: 3, lineTotal: 10_000, taxable: 9_524, tax: 476 };
  const none = { quantity: 0, amount: 0, taxable: 0, tax: 0 };

  it("refunds in proportion, and the last unit takes what is left", () => {
    const first = returnAmount(line, none, 1)!;
    expect(first).toEqual({ amount: 3_333, taxable: 3_175, tax: 159 });
    const second = returnAmount(line, { quantity: 1, ...first }, 1)!;
    const last = returnAmount(line, { quantity: 2, amount: first.amount + second.amount, taxable: first.taxable + second.taxable, tax: first.tax + second.tax }, 1)!;
    expect(first.amount + second.amount + last.amount).toBe(10_000);
    expect(first.tax + second.tax + last.tax).toBe(476);
  });

  it("refuses more than was sold", () => {
    expect(returnAmount(line, none, 4)).toBeNull();
    expect(returnAmount(line, { quantity: 3, amount: 10_000, taxable: 9_524, tax: 476 }, 1)).toBeNull();
    expect(returnAmount(line, none, 0)).toBeNull();
  });
});

describe("shift closing with memberships", () => {
  it("adds membership deposits taken in cash and takes off deposits paid back in cash", () => {
    const result = shiftExpected({
      openingCash: 10_000,
      payments: [
        { mode: "CASH", amount: 5_000 },
        { mode: "MEMBERSHIP", amount: 7_000 },
      ],
      refunds: [],
      pickups: [],
      memberships: [
        { mode: "CASH", amount: 1_000_000 },
        { mode: "UPI", amount: 500_000 },
        { mode: "CASH", amount: -200_000 },
      ],
    });
    expect(result).toMatchObject({ cash: 1_005_000, upi: 500_000, membership: 7_000, membershipDeposits: 1_500_000, refundsCash: 200_000, expectedCash: 815_000 });
  });
});

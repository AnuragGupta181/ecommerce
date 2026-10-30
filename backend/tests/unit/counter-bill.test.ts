import { describe, expect, it } from "vitest";
import { allocate, discountAmount, priceCounterBill, settlePayments, type CounterLine } from "../../src/modules/pricing/pricing.js";

const pack = (overrides: Partial<CounterLine> = {}): CounterLine => ({
  key: "atta",
  unit: "PIECE",
  quantity: 2,
  stock: [{ quantity: 10, price: 31_000, mrp: 33_000 }],
  gstRateBps: 500,
  ...overrides,
});
const loose = (overrides: Partial<CounterLine> = {}): CounterLine => ({
  key: "kaju",
  unit: "WEIGHT",
  quantity: 750,
  stock: [{ quantity: 5_000, price: 80_000, mrp: 100_000 }],
  gstRateBps: 500,
  ...overrides,
});

describe("discounts", () => {
  it("caps a discount at its base and reads percent as basis points", () => {
    expect(discountAmount({ type: "FLAT", value: 5_000 }, 3_000)).toBe(3_000);
    expect(discountAmount({ type: "PERCENT", value: 1_000 }, 12_345)).toBe(1_234);
    expect(discountAmount(undefined, 100)).toBe(0);
  });

  it("allocates exactly, largest remainder first", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(5_000, [62_000, 60_000])).toEqual([2_541, 2_459]);
    expect(allocate(10, [0, 0])).toEqual([0, 0]);
  });
});

describe("priceCounterBill", () => {
  it("prices packs and loose goods together, with GST shown for a registered shop", () => {
    const bill = priceCounterBill({ lines: [pack(), loose()], showGst: true });
    expect(bill.lines.map((line) => line.total)).toEqual([62_000, 60_000]);
    expect(bill.itemsGross).toBe(122_000);
    expect(bill.taxable + bill.cgst + bill.sgst).toBe(122_000);
    expect(bill.total).toBe(122_000);
    expect(bill.roundOff).toBe(0);
    expect(bill.savings).toBe(66_000 + 75_000 - 122_000);
  });

  it("takes a line across FEFO price tiers", () => {
    const bill = priceCounterBill({ lines: [pack({ quantity: 3, stock: [{ quantity: 1, price: 25_000, mrp: 33_000 }, { quantity: 9, price: 31_000, mrp: 33_000 }] })], showGst: false });
    expect(bill.lines[0]!.parts).toEqual([
      { quantity: 1, price: 25_000, mrp: 33_000 },
      { quantity: 2, price: 31_000, mrp: 33_000 },
    ]);
    expect(bill.total).toBe(87_000);
  });

  it("applies line discounts, then shares the bill discount by value, before GST", () => {
    const bill = priceCounterBill({ lines: [pack({ discount: { type: "PERCENT", value: 1_000 } }), loose()], billDiscount: { type: "FLAT", value: 5_000 }, showGst: true });
    expect(bill.lineDiscount).toBe(6_200);
    expect(bill.billDiscount).toBe(5_000);
    // ₹50 shared over ₹558 and ₹600.
    expect(bill.lines.map((line) => line.billDiscount)).toEqual([2_409, 2_591]);
    expect(bill.lines.map((line) => line.total)).toEqual([53_391, 57_409]);
    expect(bill.lines[0]!.taxable).toBe(Math.round((53_391 * 10_000) / 10_500));
  });

  it("rounds the bill to the rupee and records the round off", () => {
    const bill = priceCounterBill({ lines: [loose({ quantity: 333 })], showGst: false });
    expect(bill.lines[0]!.total).toBe(26_640);
    expect(bill.total).toBe(26_600);
    expect(bill.roundOff).toBe(-40);
  });

  it("lets the cashier change the price, but never above MRP", () => {
    expect(priceCounterBill({ lines: [pack({ priceOverride: 30_000 })], showGst: false }).total).toBe(60_000);
    const above = priceCounterBill({ lines: [pack({ priceOverride: 34_000 })], showGst: false });
    expect(above.hasErrors).toBe(true);
    expect(above.lines[0]!.error).toBe("Price cannot be above MRP");
  });

  it("flags lines the stock cannot cover and leaves them out of the total", () => {
    const bill = priceCounterBill({ lines: [pack(), loose({ quantity: 6_000 })], showGst: false });
    expect(bill.hasErrors).toBe(true);
    expect(bill.lines[1]!.error).toBe("Only 5000 g left");
    expect(bill.total).toBe(62_000);
  });

  it("adds extras, free or paid, outside the bill discount", () => {
    const bill = priceCounterBill({
      lines: [pack()],
      extras: [{ key: "bag", price: 1_000, quantity: 1, gstRateBps: 0 }, { key: "poly", price: 0, quantity: 1, gstRateBps: 0 }],
      billDiscount: { type: "PERCENT", value: 10_000 },
      showGst: false,
    });
    expect(bill.billDiscount).toBe(62_000);
    expect(bill.extrasTotal).toBe(1_000);
    expect(bill.total).toBe(1_000);
  });

  it("shows no GST for composition or unregistered shops", () => {
    const bill = priceCounterBill({ lines: [pack()], showGst: false });
    expect(bill).toMatchObject({ cgst: 0, sgst: 0, taxable: 62_000 });
  });
});

describe("settlePayments", () => {
  it("accepts an exact split and gives change on cash", () => {
    expect(settlePayments(75_000, [{ mode: "CASH", amount: 30_000 }, { mode: "UPI", amount: 45_000 }], 50_000)).toEqual({ changeDue: 20_000, primary: "UPI" });
    expect(settlePayments(10_000, [{ mode: "UPI", amount: 10_000 }])).toEqual({ changeDue: null, primary: "UPI" });
  });

  it("refuses splits that do not add up or cash that falls short", () => {
    expect(settlePayments(10_000, [{ mode: "CASH", amount: 9_000 }])).toHaveProperty("error");
    expect(settlePayments(10_000, [{ mode: "CASH", amount: 10_000 }], 5_000)).toHaveProperty("error");
    expect(settlePayments(10_000, [{ mode: "UPI", amount: 0 }, { mode: "CASH", amount: 10_000 }])).toHaveProperty("error");
  });
});

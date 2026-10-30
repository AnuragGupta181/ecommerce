import { describe, expect, it } from "vitest";
import { priceCounterBill, type Discount } from "../../src/modules/pricing/pricing.js";

type OfflineModule = {
  priceOfflineBill: (input: {
    lines: { unit: "PIECE" | "WEIGHT"; quantity: number; price: number; mrp: number; discount?: Discount }[];
    extras?: { price: number; quantity: number }[];
    billDiscount?: Discount;
  }) => { total: number; roundOff: number; billDiscount: number; lineDiscount: number };
};

// The portal's offline mirror lives outside this package; load it at run time so tsc's rootDir holds.
const offlinePath = new URL("../../../frontend/lib/offline-bill.ts", import.meta.url).pathname;

/** Small deterministic generator, so a failure always reproduces. */
function rng(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

describe("offline counter total matches the server", () => {
  it("gives the same paise for 500 random bills", async () => {
    const { priceOfflineBill } = (await import(offlinePath)) as OfflineModule;
    const next = rng(42);
    const pick = <T,>(items: T[]) => items[Math.floor(next() * items.length)]!;
    for (let run = 0; run < 500; run += 1) {
      const lines = Array.from({ length: 1 + Math.floor(next() * 5) }, () => {
        const unit = pick(["PIECE", "WEIGHT"] as const);
        const mrp = 1_000 + Math.floor(next() * 200_000);
        const price = Math.floor(mrp * (0.6 + next() * 0.4));
        const quantity = unit === "PIECE" ? 1 + Math.floor(next() * 6) : 50 + Math.floor(next() * 2_500);
        const discount = next() < 0.3 ? (next() < 0.5 ? { type: "FLAT" as const, value: Math.floor(next() * 5_000) } : { type: "PERCENT" as const, value: Math.floor(next() * 3_000) }) : undefined;
        return { unit, mrp, price, quantity, discount };
      });
      const extras = next() < 0.4 ? [{ price: pick([0, 1_000, 1_500]), quantity: 1 + Math.floor(next() * 2) }] : [];
      const billDiscount = next() < 0.4 ? (next() < 0.5 ? { type: "FLAT" as const, value: Math.floor(next() * 10_000) } : { type: "PERCENT" as const, value: Math.floor(next() * 2_000) }) : undefined;

      const server = priceCounterBill({
        lines: lines.map((line, index) => ({ key: `l${index}`, unit: line.unit, quantity: line.quantity, stock: [{ quantity: line.quantity, price: line.price, mrp: line.mrp }], gstRateBps: 500, priceOverride: line.price, discount: line.discount })),
        extras: extras.map((extra, index) => ({ key: `e${index}`, price: extra.price, quantity: extra.quantity, gstRateBps: 0 })),
        billDiscount,
        showGst: true,
      });
      const offline = priceOfflineBill({ lines, extras, billDiscount });
      expect({ total: offline.total, roundOff: offline.roundOff, billDiscount: offline.billDiscount, lineDiscount: offline.lineDiscount }).toEqual({
        total: server.total,
        roundOff: server.roundOff,
        billDiscount: server.billDiscount,
        lineDiscount: server.lineDiscount,
      });
    }
  });
});

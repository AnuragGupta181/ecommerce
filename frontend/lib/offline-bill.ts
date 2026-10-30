/**
 * The counter's total while it has no internet. A mirror of backend pricing.ts priceCounterBill()
 * for bills where every line carries the price charged (offline bills always do); the backend
 * parity test (tests/unit/offline-parity.test.ts) proves both give the same paise. Online, the
 * counter shows only the server's quote.
 */

export type OfflineDiscount = { type: "FLAT" | "PERCENT"; value: number };
export type OfflineLine = { unit: "PIECE" | "WEIGHT"; quantity: number; price: number; mrp: number; discount?: OfflineDiscount };
export type OfflineExtra = { price: number; quantity: number };

const UNIT_BASE = { PIECE: 1, WEIGHT: 1000 } as const;

export const amountFor = (price: number, quantity: number, unit: "PIECE" | "WEIGHT") => Math.round((price * quantity) / UNIT_BASE[unit]);

function discountAmount(discount: OfflineDiscount | undefined, base: number): number {
  if (!discount || base <= 0) return 0;
  const raw = discount.type === "FLAT" ? discount.value : Math.floor((base * discount.value) / 10_000);
  return Math.max(0, Math.min(raw, base));
}

function allocate(amount: number, weights: number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (amount <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (amount * weight) / total);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((sum, part) => sum + part, 0);
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left === 0) break;
    parts[index]! += 1;
    left -= 1;
  }
  return parts;
}

export type OfflineBill = { lines: { gross: number; lineDiscount: number; billShare: number; discount: number; total: number; error: string | null }[]; itemsGross: number; lineDiscount: number; billDiscount: number; extrasTotal: number; roundOff: number; total: number };

export function priceOfflineBill({ lines, extras = [], billDiscount }: { lines: OfflineLine[]; extras?: OfflineExtra[]; billDiscount?: OfflineDiscount }): OfflineBill {
  const priced = lines.map((line) => {
    if (line.price > line.mrp) return { gross: 0, lineDiscount: 0, error: "Price cannot be above MRP" };
    const gross = amountFor(line.price, line.quantity, line.unit);
    return { gross, lineDiscount: discountAmount(line.discount, gross), error: null as string | null };
  });
  const afterLine = priced.map((row) => (row.error ? 0 : row.gross - row.lineDiscount));
  const billCut = discountAmount(billDiscount, afterLine.reduce((sum, value) => sum + value, 0));
  const shares = allocate(billCut, afterLine);
  const out = priced.map((row, index) => ({
    gross: row.gross,
    lineDiscount: row.error ? 0 : row.lineDiscount,
    billShare: shares[index]!,
    discount: row.error ? 0 : row.lineDiscount + shares[index]!,
    total: afterLine[index]! - shares[index]!,
    error: row.error,
  }));
  const extrasTotal = extras.reduce((sum, extra) => sum + extra.price * extra.quantity, 0);
  const beforeRound = out.filter((line) => !line.error).reduce((sum, line) => sum + line.total, 0) + extrasTotal;
  const total = Math.round(beforeRound / 100) * 100;
  return {
    lines: out,
    itemsGross: out.filter((line) => !line.error).reduce((sum, line) => sum + line.gross, 0),
    lineDiscount: priced.reduce((sum, row) => sum + (row.error ? 0 : row.lineDiscount), 0),
    billDiscount: billCut,
    extrasTotal,
    roundOff: total - beforeRound,
    total,
  };
}

/** GST inside an inclusive amount, halved into CGST and SGST (odd paisa to SGST), as the backend splits it. */
export function gstSplit(inclusive: number, rateBps: number) {
  const taxable = Math.round((inclusive * 10_000) / (10_000 + rateBps));
  const tax = inclusive - taxable;
  const cgst = Math.floor(tax / 2);
  return { taxable, tax, cgst, sgst: tax - cgst };
}


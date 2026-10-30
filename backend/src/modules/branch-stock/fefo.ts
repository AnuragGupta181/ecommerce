import { amountFor, UNIT_BASE, type SellUnitName } from "../pricing/pricing.js";

/**
 * Pure batch maths for branch-stock.service.ts: which batches a sale takes from and where
 * returned units go. Dates are IST calendar days as YYYY-MM-DD strings.
 */

export type SellableBatch = { id: string; qtyLeft: number; expiryDate: string | null; receivedAt: Date };
export type BatchTake = { batchId: string; quantity: number };

/** Goods are sellable through their expiry day and not after it. */
export const isExpiredOn = (expiryDate: string | null, today: string) => expiryDate !== null && expiryDate < today;

/** First expiry, first out; goods without an expiry go last, oldest delivery first. */
export function fefoOrder(a: SellableBatch, b: SellableBatch): number {
  if (a.expiryDate !== b.expiryDate) {
    if (a.expiryDate === null) return 1;
    if (b.expiryDate === null) return -1;
    return a.expiryDate < b.expiryDate ? -1 : 1;
  }
  const byReceipt = a.receivedAt.getTime() - b.receivedAt.getTime();
  return byReceipt !== 0 ? byReceipt : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Splits `quantity` across the batches in FEFO order, skipping any already past expiry.
 * Returns null when the batches cannot cover it, so the caller fails the whole sale.
 */
export function planTake(batches: SellableBatch[], quantity: number, today: string): BatchTake[] | null {
  const takes: BatchTake[] = [];
  let remaining = quantity;
  for (const batch of [...batches].sort(fefoOrder)) {
    if (remaining === 0) break;
    if (batch.qtyLeft <= 0 || isExpiredOn(batch.expiryDate, today)) continue;
    const take = Math.min(batch.qtyLeft, remaining);
    takes.push({ batchId: batch.id, quantity: take });
    remaining -= take;
  }
  return remaining === 0 ? takes : null;
}

export type BatchMove = { batchId: string; batchDelta: number };

/**
 * Units each batch still owes back for one order or drop: the net of its earlier movements
 * (sales negative, returns positive). Batches already fully returned drop out.
 */
export function outstandingByBatch(moves: BatchMove[]): BatchTake[] {
  const net = new Map<string, number>();
  for (const move of moves) net.set(move.batchId, (net.get(move.batchId) ?? 0) - move.batchDelta);
  return [...net].filter(([, owed]) => owed > 0).map(([batchId, owed]) => ({ batchId, quantity: owed }));
}

/** Puts `quantity` back into the batches it came from; `rest` is what no batch is owed. */
export function planReturn(owed: BatchTake[], quantity: number): { puts: BatchTake[]; rest: number } {
  const puts: BatchTake[] = [];
  let remaining = quantity;
  for (const entry of owed) {
    if (remaining === 0) break;
    const put = Math.min(entry.quantity, remaining);
    puts.push({ batchId: entry.batchId, quantity: put });
    remaining -= put;
  }
  return { puts, rest: remaining };
}

/**
 * Exact cost of the units across their batches; null if any batch has no cost, since a partial
 * sum would overstate profit. Loose goods are costed per kg over grams.
 */
export function batchCostTotal(splits: { quantity: number; costPrice: number | null }[], unit: SellUnitName = "PIECE"): number | null {
  let total = 0;
  for (const split of splits) {
    if (split.costPrice === null) return null;
    total += amountFor(split.costPrice, split.quantity, unit);
  }
  return total;
}

/** Cost per piece (or per kg for loose goods) for display; reports use the exact total. */
export const unitCost = (total: number | null, quantity: number, unit: SellUnitName = "PIECE") =>
  total === null || quantity === 0 ? null : Math.round((total * UNIT_BASE[unit]) / quantity);

/** Whole days from `today` to the expiry day; 0 is the last day the goods may be sold. */
export function daysUntil(expiryDate: string, today: string): number {
  return Math.round((Date.parse(`${expiryDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/**
 * The days a shop hears about an expiring batch: when it enters the shop's window, then 3 days,
 * 1 day and on the last selling day. A daily warning for every batch would be ignored.
 */
export function expiryAlertDue(daysLeft: number, alertDays: number): boolean {
  if (daysLeft < 0 || daysLeft > alertDays) return false;
  return daysLeft === alertDays || daysLeft === 3 || daysLeft === 1 || daysLeft === 0;
}

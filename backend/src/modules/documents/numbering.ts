import type { Db } from "../../infra/db/prisma.js";
import type { DocumentSeries } from "./documents.types.js";

/**
 * Next sequential number in a series, per year: INV-2026-000123.
 * The upsert increments atomically, so concurrent transactions never share a number.
 */
export async function nextNumber(db: Db, series: DocumentSeries, now = new Date()): Promise<string> {
  const year = now.getUTCFullYear();
  const key = `${series}-${year}`;
  const counter = await db.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${key}-${String(counter.value).padStart(6, "0")}`;
}

/** Indian financial year (1 April to 31 March, IST) as "2026-27". */
export function financialYear(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const year = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

/** The start of a shop's bill numbers: its chosen prefix, else its slug in capitals. */
export function billPrefixOf(vendor: { slug: string; billPrefix: string | null }): string {
  return vendor.billPrefix ?? (vendor.slug.replace(/[^a-z0-9]/gi, "").slice(0, 10).toUpperCase() || "BILL");
}

/**
 * A shop's next counter bill number, sequential within the financial year as GST rules expect:
 * SHARMA/2026-27/000123. A `series` (one per billing device, e.g. "C1") gets its own sequence
 * so devices that bill offline never collide: SHARMA/2026-27/C1-000045.
 */
export async function nextBillNumber(db: Db, vendor: { id: string; slug: string; billPrefix: string | null }, series = "", now = new Date()): Promise<string> {
  const fy = financialYear(now);
  const key = `BILL:${vendor.id}:${fy}${series ? `:${series}` : ""}`;
  const counter = await db.counter.upsert({ where: { key }, update: { value: { increment: 1 } }, create: { key, value: 1 } });
  return `${billPrefixOf(vendor)}/${fy}/${series ? `${series}-` : ""}${String(counter.value).padStart(6, "0")}`;
}

/** Splits PREFIX/2026-27/C1-000045 into its parts; null when it is not a device-series bill number. */
export function parseBillNumber(number: string): { prefix: string; fy: string; series: string; seq: number } | null {
  const match = /^([A-Z0-9]{1,10})\/(\d{4}-\d{2})\/([A-Z0-9]{1,4})-(\d{6})$/.exec(number);
  return match ? { prefix: match[1]!, fy: match[2]!, series: match[3]!, seq: Number(match[4]) } : null;
}

/** The last number a device series used this financial year, so a counter can number bills offline. */
export async function lastBillSeq(db: Db, vendorId: string, series: string, now = new Date()): Promise<{ fy: string; seq: number }> {
  const fy = financialYear(now);
  const counter = await db.counter.findUnique({ where: { key: `BILL:${vendorId}:${fy}:${series}` } });
  return { fy, seq: counter?.value ?? 0 };
}

/** An offline bill brought its own number: move the series counter past it, never back. */
export async function adoptBillSeq(db: Db, vendorId: string, fy: string, series: string, seq: number) {
  const key = `BILL:${vendorId}:${fy}:${series}`;
  await db.counter.upsert({ where: { key }, update: {}, create: { key, value: 0 } });
  await db.counter.updateMany({ where: { key, value: { lt: seq } }, data: { value: seq } });
}

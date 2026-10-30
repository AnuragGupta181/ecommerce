/**
 * The counter's offline safety net, all in localStorage: the last catalog, a queue of bills and
 * stock moves made without internet, and this device's bill series. The queue syncs itself when
 * the connection returns; the server stores each bill once (clientId) under its device number.
 */

export type QueueKind = "bill" | "stock-in" | "stock-out";
export type QueueItem = { id: string; kind: QueueKind; payload: unknown; label: string; createdAt: number; status: "pending" | "failed"; error?: string };
export type DeviceSeries = { series: string; prefix: string; fy: string; lastSeq: number };

const read = <T>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the counter keeps working, but this item is not kept.
  }
};

const queueKey = (branchId: string) => `haat-pos-queue:${branchId}`;
const catalogKey = (branchId: string) => `haat-pos-catalog:${branchId}`;
const DEVICE_KEY = "haat-pos-device";

export const loadQueue = (branchId: string) => read<QueueItem[]>(queueKey(branchId), []);
export const saveQueue = (branchId: string, items: QueueItem[]) => write(queueKey(branchId), items);

export function enqueue(branchId: string, item: Omit<QueueItem, "id" | "createdAt" | "status">): QueueItem[] {
  const next = [...loadQueue(branchId), { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now(), status: "pending" as const }];
  saveQueue(branchId, next);
  return next;
}

export const cacheCatalog = <T>(branchId: string, items: T[]) => write(catalogKey(branchId), { at: Date.now(), items });
export const cachedCatalog = <T>(branchId: string) => read<{ at: number; items: T[] } | null>(catalogKey(branchId), null);

export const loadDevice = () => read<DeviceSeries | null>(DEVICE_KEY, null);
export const saveDevice = (device: DeviceSeries) => write(DEVICE_KEY, device);

/** Indian financial year in IST, as the backend counts bill numbers. */
export function financialYear(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const year = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

/** The next bill number for this device while offline; the series restarts each financial year. */
export function takeOfflineNumber(device: DeviceSeries, now = new Date()): { number: string; device: DeviceSeries } {
  const fy = financialYear(now);
  const seq = (device.fy === fy ? device.lastSeq : 0) + 1;
  const next = { ...device, fy, lastSeq: seq };
  return { number: `${device.prefix}/${fy}/${device.series}-${String(seq).padStart(6, "0")}`, device: next };
}

/** A bill saved online moved the device's series too; remember the highest number seen. */
export function noteOnlineNumber(device: DeviceSeries, number: string): DeviceSeries {
  const match = /\/(\d{4}-\d{2})\/[A-Z0-9]{1,4}-(\d{6})$/.exec(number);
  if (!match) return device;
  const seq = Number(match[2]);
  return match[1] === device.fy ? { ...device, lastSeq: Math.max(device.lastSeq, seq) } : { ...device, fy: match[1]!, lastSeq: seq };
}

/** A failed fetch (no network) rather than a refusal from the server. */
export const isNetworkError = (error: unknown) => error instanceof TypeError || (error instanceof Error && /fetch|network|load failed/i.test(error.message));

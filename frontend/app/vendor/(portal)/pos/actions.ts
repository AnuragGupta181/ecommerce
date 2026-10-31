"use server";

import { revalidatePath } from "next/cache";
import type { CounterBill, CounterBillInput, CounterQuote, CounterShift, PosItem } from "@/lib/marketplace-types";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireVendor } from "@/lib/server/session";
import type { CustomerTags } from "@/lib/types";

export async function loadPosCatalog(branchId: string) {
  await requireVendor();
  return runAction(() => api.get<PosItem[]>("/vendor/pos/catalog", { branchId }));
}

export async function quoteBill(input: CounterBillInput) {
  await requireVendor();
  return runAction(() => api.post<CounterQuote>("/vendor/pos/quote", input));
}

export type SaveBillInput = CounterBillInput & {
  clientId: string;
  expectedTotal?: number;
  offline?: boolean;
  number?: string;
  soldAt?: string;
  payments: { mode: "CASH" | "UPI" | "COINS" | "OTHER" | "MEMBERSHIP"; amount: number; reference?: string }[];
  cashTendered?: number;
  customerName?: string;
  customerPhone?: string;
  series?: string;
  ownerPin?: string;
};

export async function saveBill(input: SaveBillInput) {
  await requireVendor();
  return runAction(async () => {
    const bill = await api.post<CounterBill>("/vendor/counter-sales", input);
    revalidatePath("/vendor/counter");
    revalidatePath("/vendor/stock");
    return bill;
  });
}

export type StockInLine = {
  listingId: string;
  quantity: number;
  batchNo?: string;
  mfgDate?: string;
  expiryDate?: string;
  costPrice?: number;
  mrp?: number;
  salePrice?: number;
  hold: boolean;
};

export async function saveStockIn(input: { branchId: string; supplier?: string; invoiceNo?: string; note?: string; lines: StockInLine[] }) {
  await requireVendor();
  return runAction(async () => {
    const result = await api.post<{ lines: { listingId: string; batchId: string; quantity: number }[] }>("/vendor/pos/stock-in", input);
    revalidatePath("/vendor/stock");
    return result;
  });
}

export type StockOutReason = "DAMAGED" | "EXPIRED" | "OWN_USE" | "SUPPLIER_RETURN" | "OTHER";

export async function saveStockOut(input: { branchId: string; reason: StockOutReason; note?: string; ownerPin?: string; lines: { listingId: string; quantity: number; batchId?: string }[] }) {
  await requireVendor();
  return runAction(async () => {
    const result = await api.post<{ loss: number; lossKnown: boolean }>("/vendor/pos/stock-out", input);
    revalidatePath("/vendor/stock");
    return result;
  });
}

export async function linkCode(input: { branchId: string; listingId: string; code: string }) {
  await requireVendor();
  return runAction(() => api.post<{ listingId: string; barcode: string }>("/vendor/pos/link-barcode", input));
}

export type PosCustomer = {
  phone: string;
  registered: boolean;
  name: string | null;
  coinBalance: number;
  redeemable: number;
  pendingCoins: number;
  /** How they buy at this shop; null on a first visit. */
  tags: Pick<CustomerTags, "activity" | "vip" | "lastAt" | "visits90"> | null;
  /** The shop's membership on this phone; `available` is what this bill can take from it. */
  membership: { id: string; planName: string; status: "ACTIVE" | "EXPIRED"; endsAt: string; depositBalance: number; bonusBalance: number; available: number } | null;
};

export async function findCustomer(phone: string, total: number) {
  await requireVendor();
  return runAction(() => api.get<PosCustomer>("/vendor/pos/customer", { phone, total }));
}


export type PickupRow = {
  id: string;
  orderNumber: string;
  status: "PLACED" | "CONFIRMED" | "PACKED" | "READY_FOR_PICKUP";
  paymentStatus: "PENDING" | "PAID" | "REFUNDED";
  paymentMethod: string;
  paymentClaimedAt: string | null;
  paymentReference: string | null;
  payable: number;
  readyAt: string | null;
  pickupOverdueAt: string | null;
  createdAt: string;
  customerName: string | null;
  customerPhone: string | null;
  items: { productName: string; variantLabel: string; quantity: number; lineTotal: number }[];
};

export async function loadPickups(branchId: string) {
  await requireVendor();
  return runAction(() => api.get<PickupRow[]>("/vendor/pos/pickups", { branchId }));
}

export async function markPickupReady(orderId: string) {
  await requireVendor();
  return runAction(async () => {
    await api.patch(`/vendor/orders/${orderId}/status`, { status: "READY_FOR_PICKUP" });
    revalidatePath("/vendor/orders");
  });
}

export async function confirmPickupPayment(orderId: string, reference?: string) {
  await requireVendor();
  return runAction(async () => {
    await api.post(`/vendor/orders/${orderId}/confirm-payment`, { reference });
    revalidatePath("/vendor/orders");
  });
}

export async function handOverPickup(orderId: string, code: string, reference?: string) {
  await requireVendor();
  return runAction(async () => {
    await api.post(`/vendor/orders/${orderId}/hand-over`, { code, reference });
    revalidatePath("/vendor/orders");
  });
}

export async function loadSeries(series: string) {
  await requireVendor();
  return runAction(() => api.get<{ series: string; prefix: string; fy: string; lastSeq: number }>("/vendor/pos/series", { series }));
}

export type StockMismatchRow = { id: string; quantity: number; unit: "PIECE" | "WEIGHT"; product: string; stockNow: number; createdAt: string; bill: { id: string; number: string; createdAt: string } | null };

export async function loadMismatches() {
  await requireVendor();
  return runAction(() => api.get<StockMismatchRow[]>("/vendor/pos/mismatches"));
}

export async function resolveMismatch(id: string, note?: string) {
  await requireVendor();
  return runAction(() => api.post(`/vendor/pos/mismatches/${id}/resolve`, { note }));
}


export async function loadShift(branchId: string, series?: string) {
  await requireVendor();
  return runAction(() => api.get<CounterShift | null>("/vendor/pos/shifts/current", { branchId, series }));
}

export async function openShift(input: { branchId: string; series?: string; openingCash: number }) {
  await requireVendor();
  return runAction(() => api.post<CounterShift>("/vendor/pos/shifts/open", input));
}

export async function closeShift(id: string, input: { countedCash: number; note?: string }) {
  await requireVendor();
  return runAction(async () => {
    const shift = await api.post<CounterShift>(`/vendor/pos/shifts/${id}/close`, input);
    revalidatePath("/vendor/counter");
    return shift;
  });
}

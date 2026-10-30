"use server";

import { revalidatePath } from "next/cache";
import type { CounterBill, CounterBillInput, CounterQuote, PosItem } from "@/lib/marketplace-types";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireVendor } from "@/lib/server/session";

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
  expectedTotal: number;
  payments: { mode: "CASH" | "UPI" | "COINS" | "OTHER"; amount: number; reference?: string }[];
  cashTendered?: number;
  customerName?: string;
  customerPhone?: string;
  series?: string;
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

export async function saveStockOut(input: { branchId: string; reason: StockOutReason; note?: string; lines: { listingId: string; quantity: number; batchId?: string }[] }) {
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

export type PosCustomer = { phone: string; registered: boolean; name: string | null; coinBalance: number; redeemable: number; pendingCoins: number };

export async function findCustomer(phone: string, total: number) {
  await requireVendor();
  return runAction(() => api.get<PosCustomer>("/vendor/pos/customer", { phone, total }));
}


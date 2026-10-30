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
  payments: { mode: "CASH" | "UPI" | "OTHER"; amount: number; reference?: string }[];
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

"use server";

import { revalidatePath } from "next/cache";
import type { AcceptReturnInput, CounterReturnRequest, RefundQuote, ReturnDetail, ReturnLine, ReturnLookup, ReturnPolicy } from "@/lib/returns";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireVendor } from "@/lib/server/session";

function refresh(id: string) {
  revalidatePath(`/vendor/returns/${id}`);
  revalidatePath("/vendor/returns");
  revalidatePath("/vendor/orders");
  revalidatePath("/vendor");
}

export async function findReturn(q: string) {
  await requireVendor();
  return runAction(() => api.get<ReturnLookup>("/vendor/returns/lookup", { q }));
}

export async function openCounterReturn(input: CounterReturnRequest) {
  await requireVendor();
  return runAction(async () => {
    const { id } = await api.post<ReturnDetail>("/vendor/returns", input);
    refresh(id);
    return { id };
  });
}

export async function quoteReturn(id: string, items: ReturnLine[]) {
  await requireVendor();
  return runAction(() => api.post<RefundQuote>(`/vendor/returns/${id}/quote`, { items }));
}

export async function acceptReturn(id: string, input: AcceptReturnInput) {
  await requireVendor();
  return runAction(async () => {
    await api.post(`/vendor/returns/${id}/accept`, input);
    refresh(id);
  });
}

export async function rejectReturn(id: string, reason: string) {
  await requireVendor();
  return runAction(async () => {
    await api.post(`/vendor/returns/${id}/reject`, { reason });
    refresh(id);
  });
}

export async function saveReturnRule(categoryId: string, input: { policy: ReturnPolicy; hours: number | null }) {
  await requireVendor();
  return runAction(async () => {
    await api.put(`/vendor/return-policies/${categoryId}`, input);
    revalidatePath("/vendor/return-rules");
  });
}

export async function removeReturnRule(categoryId: string) {
  await requireVendor();
  return runAction(async () => {
    await api.delete(`/vendor/return-policies/${categoryId}`);
    revalidatePath("/vendor/return-rules");
  });
}

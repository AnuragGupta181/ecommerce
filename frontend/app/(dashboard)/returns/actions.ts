"use server";

import { revalidatePath } from "next/cache";
import type { AcceptReturnInput, RefundQuote, ReturnLine, ReturnPolicy } from "@/lib/returns";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/session";

function refresh(id: string) {
  revalidatePath(`/returns/${id}`);
  revalidatePath("/returns");
  revalidatePath("/orders");
}

export async function quoteReturn(id: string, items: ReturnLine[]) {
  await requireAdmin();
  return runAction(() => api.post<RefundQuote>(`/admin/returns/${id}/quote`, { items }));
}

export async function acceptReturn(id: string, input: AcceptReturnInput) {
  await requireAdmin();
  return runAction(async () => {
    await api.post(`/admin/returns/${id}/accept`, input);
    refresh(id);
  });
}

export async function rejectReturn(id: string, reason: string) {
  await requireAdmin();
  return runAction(async () => {
    await api.post(`/admin/returns/${id}/reject`, { reason });
    refresh(id);
  });
}

export async function saveShopReturnRule(vendorId: string, categoryId: string, input: { policy: ReturnPolicy; hours: number | null }) {
  await requireAdmin();
  return runAction(async () => {
    await api.put(`/admin/return-policies/${vendorId}/${categoryId}`, input);
    revalidatePath(`/vendors/${vendorId}/return-rules`);
  });
}

export async function removeShopReturnRule(vendorId: string, categoryId: string) {
  await requireAdmin();
  return runAction(async () => {
    await api.delete(`/admin/return-policies/${vendorId}/${categoryId}`);
    revalidatePath(`/vendors/${vendorId}/return-rules`);
  });
}

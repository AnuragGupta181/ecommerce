"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireVendor } from "@/lib/server/session";
import type { Membership } from "@/lib/types";

export type PlanFields = { name: string; deposit: number; bonus: number; durationDays: number; isActive?: boolean };

export async function saveMembershipPlan(id: string | null, fields: PlanFields) {
  await requireVendor();
  return runAction(async () => {
    if (id) await api.patch(`/vendor/membership-plans/${id}`, fields);
    else await api.post("/vendor/membership-plans", fields);
    revalidatePath("/vendor/memberships");
  });
}

export async function sellMembership(fields: { planId: string; phone: string; name?: string; mode: "CASH" | "UPI"; reference?: string; branchId: string }) {
  await requireVendor();
  return runAction(async () => {
    const membership = await api.post<Membership>("/vendor/memberships", { ...fields, name: fields.name || undefined, reference: fields.reference || undefined });
    revalidatePath("/vendor/memberships");
    return membership;
  });
}

export async function refundMembership(id: string, fields: { mode: "CASH" | "UPI"; reference?: string; branchId: string; ownerPin?: string }) {
  await requireVendor();
  return runAction(async () => {
    await api.post(`/vendor/memberships/${id}/refund`, { ...fields, reference: fields.reference || undefined, ownerPin: fields.ownerPin || undefined });
    revalidatePath(`/vendor/memberships/${id}`);
    revalidatePath("/vendor/memberships");
  });
}

/** The shop saw the customer's UPI payment: the plan is sold to their phone. */
export async function confirmMembershipPurchase(id: string) {
  await requireVendor();
  return runAction(async () => {
    const membership = await api.post<Membership>(`/vendor/membership-purchases/${id}/confirm`, {});
    revalidatePath("/vendor/memberships");
    return membership;
  });
}

export async function rejectMembershipPurchase(id: string, reason: string) {
  await requireVendor();
  return runAction(async () => {
    await api.post(`/vendor/membership-purchases/${id}/reject`, { reason });
    revalidatePath("/vendor/memberships");
  });
}

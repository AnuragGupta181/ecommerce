"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import type { Membership, MembershipPurchase } from "@/lib/types";
import { useLiveInterval } from "./use-live-interval";

/** The shopper's memberships at shops, found by the phone on their account. */
export function useMemberships() {
  return useQuery({ queryKey: ["memberships"], queryFn: () => api.get<Membership[]>("/memberships") });
}

/**
 * The shopper's membership purchases, open first. Polls (while the tab is visible) only when a
 * claimed payment waits for the shop, so the page moves on when the shop confirms or rejects it.
 */
export function useMembershipPurchases() {
  const live = useLiveInterval(20_000);
  return useQuery({
    queryKey: ["membership-purchases"],
    queryFn: () => api.get<MembershipPurchase[]>("/memberships/purchases"),
    refetchInterval: (query) => (live && query.state.data?.some((purchase) => purchase.status === "CLAIMED") ? live : false),
  });
}

function useRefreshMemberships() {
  const queryClient = useQueryClient();
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: ["membership-purchases"] }), queryClient.invalidateQueries({ queryKey: ["memberships"] })]);
}

/** Starts paying for a plan, or reopens the open purchase for it (the API decides which). */
export function useStartMembershipPurchase() {
  const refresh = useRefreshMemberships();
  return useMutation({ mutationFn: (planId: string) => api.post<MembershipPurchase>("/memberships/purchases", { planId }), onSuccess: refresh });
}

/** "I have paid": the shop looks for the money and confirms. */
export function useClaimMembershipPurchase() {
  const refresh = useRefreshMemberships();
  return useMutation({
    mutationFn: ({ id, reference }: { id: string; reference?: string }) => api.post<MembershipPurchase>(`/memberships/purchases/${id}/claim`, { reference }),
    onSuccess: refresh,
  });
}

export function useCancelMembershipPurchase() {
  const refresh = useRefreshMemberships();
  return useMutation({ mutationFn: (id: string) => api.post<MembershipPurchase>(`/memberships/purchases/${id}/cancel`), onSuccess: refresh });
}

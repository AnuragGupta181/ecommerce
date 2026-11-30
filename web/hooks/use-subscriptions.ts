"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/components/providers";
import { api } from "@/lib/client/api";
import type { Address, SubscriptionDetail, SubscriptionInput, SubscriptionQuote, SubscriptionSummary } from "@/lib/types";

/** The server computes every date and rupee; the page only shows the breakdown it returns. */
export function useSubscriptionQuote(input: SubscriptionInput | null) {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: ["subscription-quote", input],
    enabled: signedIn && input !== null && input.weekdays > 0,
    queryFn: () => api.post<SubscriptionQuote>("/subscriptions/quote", input),
    placeholderData: keepPreviousData,
  });
}

/**
 * The shopper's addresses, shared with the account pages' cache, but only asked for when signed
 * in: a guest's 401 would otherwise fire the session-expired redirect on a public page.
 */
export function useShopperAddresses() {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ["addresses"], enabled: signedIn, queryFn: () => api.get<Address[]>("/addresses") });
}

function useInvalidateSubscriptions() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
}

export function useSubscribe() {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({ mutationFn: (input: SubscriptionInput & { addressId: string }) => api.post<{ id: string }>("/subscriptions", input), onSuccess: invalidate });
}

export function useSubscriptions() {
  return useQuery({ queryKey: ["subscriptions", "list"], queryFn: () => api.get<SubscriptionSummary[]>("/subscriptions", { limit: 50 }) });
}

export function useSubscription(id: string) {
  return useQuery({ queryKey: ["subscriptions", "detail", id], queryFn: () => api.get<SubscriptionDetail>(`/subscriptions/${id}`) });
}

export function useSkipDelivery(id: string) {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({ mutationFn: (input: { date: string; skip: boolean }) => api.post(`/subscriptions/${id}/skip`, input), onSuccess: invalidate });
}

export function usePauseSubscription(id: string) {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({ mutationFn: (input: { fromDate: string; toDate: string }) => api.post(`/subscriptions/${id}/pauses`, input), onSuccess: invalidate });
}

export function useResumePause(id: string) {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({ mutationFn: (pauseId: string) => api.delete(`/subscriptions/${id}/pauses/${pauseId}`), onSuccess: invalidate });
}

export function useCancelSubscription(id: string) {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({ mutationFn: (reason: string) => api.post(`/subscriptions/${id}/cancel`, { reason }), onSuccess: invalidate });
}

export function useRenewSubscription(id: string) {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({ mutationFn: () => api.post<{ id: string }>(`/subscriptions/${id}/renew`), onSuccess: invalidate });
}

/** Opens (or reuses) the shopper's thread with this shop, as the app's "Message shop" does. */
export function useOpenShopChat() {
  return useMutation({ mutationFn: (vendorId: string) => api.post<{ id: string }>(`/chat/vendors/${vendorId}`) });
}

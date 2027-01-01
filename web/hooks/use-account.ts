"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { placeOfPincode } from "@/lib/client/location";
import { reachableDocumentUrl, type DocumentKind } from "@/lib/document-link";
import { presetByPincode, type Point } from "@/lib/geo";
import type { Address, AddressInput, AppNotification, Coins, ProductCard, ReferralSummary, StoreSettings, User } from "@/lib/types";

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me"), staleTime: 60_000 });
}

export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: () => api.get<StoreSettings>("/settings"), staleTime: 5 * 60_000 });
}

export function useAddresses() {
  return useQuery({ queryKey: ["addresses"], queryFn: () => api.get<Address[]>("/addresses") });
}

export function useSaveAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: AddressInput }) => (id ? api.patch<Address>(`/addresses/${id}`, input) : api.post<Address>("/addresses", input)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
      // The delivery fee depends on the address pin.
      queryClient.invalidateQueries({ queryKey: ["quote"] });
    },
  });
}

/** Where a fully typed pincode is, to compare with the pin. Null when unknown: it never blocks the form. */
export function usePincodePoint(pincode: string) {
  return useQuery<Point | null>({
    queryKey: ["geo", "pincode", pincode],
    queryFn: () => presetByPincode(pincode) ?? placeOfPincode(pincode),
    enabled: /^[1-9]\d{5}$/.test(pincode),
    staleTime: Infinity,
  });
}

export function useDeleteAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/addresses/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["addresses"] }),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (input: { name?: string; phone?: string }) => api.patch<User>("/profile", input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      // The /api route rewrote the name cookie; re-render the server header so it shows.
      router.refresh();
    },
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: (input: { currentPassword: string; newPassword: string }) => api.post("/auth/password/change", input) });
}

export function useReferralSummary() {
  return useQuery({ queryKey: ["referrals", "me"], queryFn: () => api.get<ReferralSummary>("/profile/referrals") });
}

export function useCoins() {
  return useQuery({ queryKey: ["coins"], queryFn: () => api.get<Coins>("/coins", { limit: 50 }) });
}

export function useNotifications() {
  return useQuery({ queryKey: ["notifications"], queryFn: () => api.get<AppNotification[]>("/notifications", { limit: 50 }) });
}

export function useUnreadCount(enabled = true) {
  return useQuery({ queryKey: ["notifications", "unread"], enabled, queryFn: () => api.get<{ count: number }>("/notifications/unread-count"), select: (data) => data.count });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: () => api.post("/notifications/read-all"), onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }) });
}

export function useWishlist() {
  return useQuery({ queryKey: ["wishlist"], queryFn: () => api.get<ProductCard[]>("/wishlist") });
}

/**
 * PDFs need the session, which a plain link can't carry. The API hands out a 15-minute signed
 * link instead (same as the app), opened in a new tab.
 */
export function useOpenDocument() {
  return useMutation({
    mutationFn: async ({ kind, id }: { kind: DocumentKind; id: string }) => {
      const { url } = await api.post<{ url: string; expiresInSeconds: number }>(`/documents/${kind}/${id}/link`);
      // Through our own pass-through: the signed link names the API host, which stays private.
      return reachableDocumentUrl(url, "/api");
    },
  });
}

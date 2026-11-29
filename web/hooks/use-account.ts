"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import type { Address, AddressInput, StoreSettings, User } from "@/lib/types";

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

export function useDeleteAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/addresses/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["addresses"] }),
  });
}

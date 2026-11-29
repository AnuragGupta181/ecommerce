"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/components/providers";
import { api } from "@/lib/client/api";

/** Basket badge count. Guests have no basket, so nothing is fetched for them. */
export function useCartCount() {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: ["cart", "count"],
    enabled: signedIn,
    queryFn: () => api.get<{ count: number }>("/cart/count"),
    select: (data) => data.count,
  });
}

export type AddToCartInput = { variantId: string; quantity: number; branchId?: string; replaceCart?: boolean };

export function useAddToCart() {
  const queryClient = useQueryClient();
  return useMutation({
    /** Without `branchId` the server picks the best shop for the location; `replaceCart` starts over after a shop conflict. */
    mutationFn: (input: AddToCartInput) => api.post("/cart/items", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cart"] }),
  });
}

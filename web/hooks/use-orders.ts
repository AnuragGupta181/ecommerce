"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import { shrinkPhoto } from "@/lib/client/shrink-photo";
import type { OrderFilter } from "@/lib/orders";
import type { ReturnRequest } from "@/lib/returns";
import type { OrderDetail, OrderSummary } from "@/lib/types";
import { useLiveInterval } from "./use-live-interval";

export function useOrders(status: OrderFilter) {
  return useInfiniteQuery({
    queryKey: ["orders", "list", status ?? "all"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.page<OrderSummary>("/orders", { status, page: pageParam, limit: 15 }),
    getNextPageParam: (last) => (last.meta && last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
}

/** Polls while visible so the timeline moves as the shop and rider update it. */
export function useOrder(id: string) {
  const refetchInterval = useLiveInterval(30_000);
  return useQuery({ queryKey: ["orders", "detail", id], queryFn: () => api.get<OrderDetail>(`/orders/${id}`), refetchInterval });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post(`/orders/${id}/cancel`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["coins"] });
    },
  });
}

/** Sends the photo first, then the request that points to it. */
export function useRequestReturn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, photo, ...input }: Omit<ReturnRequest, "photoUrl"> & { id: string; photo?: File }) => {
      let photoUrl: string | undefined;
      if (photo) {
        const form = new FormData();
        form.set("file", await shrinkPhoto(photo), "return.jpg");
        photoUrl = (await api.post<{ url: string }>("/uploads/return-photo", form)).url;
      }
      return api.post(`/orders/${id}/return`, { ...input, photoUrl });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}

export function useCancelReturn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/orders/${id}/return/cancel`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}

export function useSubmitReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { productId: string; rating: number; title?: string; comment?: string }) => api.post("/reviews", input),
    onSuccess: () => {
      for (const key of ["orders", "product", "reviews"]) queryClient.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Paid by UPI to the shop: tells the shop to check and confirm. */
export function useClaimUpiPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reference }: { id: string; reference?: string }) => api.post(`/orders/${id}/upi-paid`, { reference }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}

/** The shopper cannot collect: a rider brings it to this address instead. */
export function useDeliverInstead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, addressId }: { id: string; addressId: string }) => api.post(`/orders/${id}/deliver-instead`, { addressId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}

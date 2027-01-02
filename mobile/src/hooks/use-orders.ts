import { File } from "expo-file-system";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ReturnRequest } from "@/lib/returns";
import type { OrderDetail, OrderStatus, OrderSummary } from "@/lib/types";
import { useLiveInterval } from "./use-live-interval";

export type OrderFilter = "active" | "delivered" | "cancelled" | "returns" | undefined;

export function useOrders(status: OrderFilter) {
  return useInfiniteQuery({
    queryKey: ["orders", "list", status ?? "all"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.page<OrderSummary>("/orders", { status, page: pageParam, limit: 15 }),
    getNextPageParam: (last) => (last.meta && last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
}

/** Statuses the shop or rider no longer moves on their own, so tracking can stop polling. */
const SETTLED: readonly OrderStatus[] = ["DELIVERED", "CANCELLED", "RETURNED", "RETURN_REJECTED"];
const TRACKING_INTERVAL = 15_000;

export function useOrder(id: string) {
  // The tracking screen is open while the shop confirms, packs and dispatches: follow it live.
  const liveInterval = useLiveInterval(TRACKING_INTERVAL);
  return useQuery({
    queryKey: ["orders", "detail", id],
    queryFn: () => api.get<OrderDetail>(`/orders/${id}`),
    refetchInterval: (query) => (query.state.data && SETTLED.includes(query.state.data.status) ? false : liveInterval),
  });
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

/** Sends the photo (a local file uri) first, then the request that points to it. */
export function useRequestReturn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, photo, ...input }: Omit<ReturnRequest, "photoUrl"> & { id: string; photo?: string }) => {
      let photoUrl: string | undefined;
      if (photo) {
        const form = new FormData();
        // Expo's fetch reads a File; React Native's old `{ uri }` part is not supported by it.
        form.append("file", new File(photo));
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
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["product"] });
      queryClient.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
}

/** Pickup paid by UPI to the shop: tells the shop to check and confirm. */
export function useClaimUpiPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reference }: { id: string; reference?: string }) => api.post(`/orders/${id}/upi-paid`, { reference }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}

/** The customer cannot collect: a rider brings it to this address instead. */
export function useDeliverInstead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, addressId }: { id: string; addressId: string }) => api.post(`/orders/${id}/deliver-instead`, { addressId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}


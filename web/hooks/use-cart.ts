"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { useSession } from "@/components/providers";
import { api } from "@/lib/client/api";
import { checkoutAttempt, type CheckoutAttempt } from "@/lib/idempotency";
import type { Cart, CartCoupon, CartLine, CartShopOption, OrderMembership, PayLaterBlock, PaymentMethod, PlacedOrder, PriceSummary, Shop } from "@/lib/types";
import { useLiveInterval } from "./use-live-interval";
import { BOT_CHECK_HEADER } from "@/lib/server/forward-rules";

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

/** The server prices everything; the page only passes the shopper's choices. Polls so stock and shop hours stay current. */
export function useCart(options: { coupon?: string; useCoins?: boolean }) {
  const refetchInterval = useLiveInterval();
  return useQuery({
    queryKey: ["cart", "detail", options],
    refetchInterval,
    placeholderData: keepPreviousData,
    queryFn: () => api.get<Cart>("/cart", { coupon: options.coupon, useCoins: options.useCoins || undefined }),
  });
}

export function useCartCoupons(enabled: boolean) {
  return useQuery({ queryKey: ["cart", "coupons"], enabled, queryFn: () => api.get<CartCoupon[]>("/cart/coupons") });
}

function useInvalidateCart() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["cart"] });
}

export type AddToCartInput = { variantId: string; quantity: number; branchId?: string; replaceCart?: boolean };

export function useAddToCart() {
  const invalidate = useInvalidateCart();
  return useMutation({
    /** Without `branchId` the server picks the best shop for the location; `replaceCart` starts over after a shop conflict. */
    mutationFn: (input: AddToCartInput) => api.post("/cart/items", input),
    onSuccess: invalidate,
  });
}

export function useUpdateCartItem() {
  const invalidate = useInvalidateCart();
  return useMutation({ mutationFn: ({ id, quantity }: { id: string; quantity: number }) => api.patch(`/cart/items/${id}`, { quantity }), onSuccess: invalidate });
}

export function useRemoveCartItem() {
  const invalidate = useInvalidateCart();
  return useMutation({ mutationFn: (id: string) => api.delete(`/cart/items/${id}`), onSuccess: invalidate });
}

export function useSaveForLater() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/cart/items/${id}/save-for-later`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    },
  });
}

/** Other shops that could fill this basket, for "switch shop". */
export function useCartShops(enabled: boolean) {
  return useQuery({ queryKey: ["cart", "shops"], enabled, queryFn: () => api.get<CartShopOption[]>("/cart/shops") });
}

export function useSwitchShop() {
  const invalidate = useInvalidateCart();
  return useMutation({ mutationFn: (branchId: string) => api.post("/cart/shop", { branchId }), onSuccess: invalidate });
}

export type CheckoutInput = {
  couponCode?: string;
  useCoins?: boolean;
  /** Pay what the shop membership allows; the rest by the payment method. */
  useMembership?: boolean;
  /** "Buy now": one item, without touching the basket. */
  items?: { variantId: string; quantity: number }[];
  branchId?: string;
  addressId?: string;
  /** PICKUP: collect at the shop, no delivery fee. */
  fulfilment?: "DELIVERY" | "PICKUP";
};

/** `deliverable` is false when the shop is closed or doesn't reach this address/point (orders would get SHOP_UNAVAILABLE). */
export type Quote = { items: CartLine[]; summary: PriceSummary; shop?: Shop | null; deliverable?: boolean; payLater?: PayLaterBlock | null; membership?: OrderMembership | null; upiToShop?: boolean };

export function useQuote(input: CheckoutInput, enabled = true) {
  return useQuery({
    queryKey: ["quote", input],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: () => api.post<Quote>("/orders/quote", input),
  });
}

export function usePlaceOrder() {
  const queryClient = useQueryClient();
  const attempt = useRef<CheckoutAttempt | null>(null);
  return useMutation({
    // expectedPayable is part of the body, so a new total also gets a new Idempotency-Key.
    mutationFn: ({ botToken, ...input }: CheckoutInput & { paymentMethod: PaymentMethod; note?: string; expectedPayable: number; botToken: string }) => {
      attempt.current = checkoutAttempt(attempt.current, input);
      return api.post<PlacedOrder>("/orders", input, { "Idempotency-Key": attempt.current.key, [BOT_CHECK_HEADER]: botToken });
    },
    onSuccess: () => {
      attempt.current = null;
      for (const key of ["cart", "orders", "coins", "me", "quote"]) queryClient.invalidateQueries({ queryKey: [key] });
    },
  });
}

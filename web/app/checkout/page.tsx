import type { Metadata } from "next";
import { Suspense } from "react";
import { Checkout } from "@/components/checkout/checkout";

export const metadata: Metadata = { title: "Checkout" };

/** Signed-in only (proxy.ts). Basket checkout, or "Buy now" with ?variantId=&quantity=&branchId=. */
export default function CheckoutPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">Checkout</h1>
      <Suspense fallback={<div role="status" aria-busy="true" aria-label="Preparing checkout" className="h-96 animate-pulse rounded-xl bg-cream" />}>
        <Checkout />
      </Suspense>
    </div>
  );
}

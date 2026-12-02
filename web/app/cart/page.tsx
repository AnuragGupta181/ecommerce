import type { Metadata } from "next";
import { Suspense } from "react";
import { Basket } from "@/components/cart/basket";

export const metadata: Metadata = { title: "Your basket" };

/** Signed-in only: proxy.ts sends guests to login and back. */
export default function CartPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">Your basket</h1>
      <Suspense>
        <Basket />
      </Suspense>
    </div>
  );
}

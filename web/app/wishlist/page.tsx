import type { Metadata } from "next";
import { Suspense } from "react";
import { Wishlist } from "@/components/account/wishlist";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">Wishlist</h1>
      <Suspense>
        <Wishlist />
      </Suspense>
    </div>
  );
}

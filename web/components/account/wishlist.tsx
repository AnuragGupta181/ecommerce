"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { EmptyShelf, ProductGrid } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { useWishlist } from "@/hooks/use-account";
import { errorMessage } from "@/lib/api-error";

export function Wishlist() {
  const wishlist = useWishlist();
  if (wishlist.isPending) return <div role="status" aria-busy="true" aria-label="Loading wishlist" className="h-96 animate-pulse rounded-xl bg-cream" />;
  if (wishlist.isError) return <ErrorBoard title="Your wishlist is out of reach" message={errorMessage(wishlist.error)} action={null} />;
  if (wishlist.data.length === 0) {
    return (
      <EmptyShelf doodle="emptyWishlist" title="Your wishlist is empty" message="Tap the heart on any product to save it here.">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-awning px-5 font-semibold text-awning-ink hover:bg-awning-deep">
          <Heart aria-hidden className="size-5" /> Start shopping
        </Link>
      </EmptyShelf>
    );
  }
  return (
    <>
      <p className="text-ink-soft" role="status">
        {wishlist.data.length} saved
      </p>
      <ProductGrid items={wishlist.data} label="Saved products" />
    </>
  );
}

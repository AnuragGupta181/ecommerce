"use client";

import Link from "next/link";
import { useCartCount } from "@/hooks/use-cart";

/**
 * The woven basket with its count; the badge pops when the count changes. The accessible name
 * is built from the visible text ("Basket 2 items") so voice control users can say what they see.
 */
export function BasketLink() {
  const { data: count = 0 } = useCartCount();
  return (
    <Link href="/cart" className="relative grid min-h-11 min-w-11 place-items-center" data-testid="basket-link">
      <span className="woven relative grid h-9 w-16 place-items-center rounded-t-lg rounded-b-2xl border-[0.1875rem] border-wood-dark text-[0.7rem] font-bold tracking-tight text-on-wood">
        <span aria-hidden className="absolute -top-3 left-3 right-3 h-3 rounded-t-full border-[0.1875rem] border-b-0 border-wood-dark" />
        {/* Solid strip behind the word: cream on the woven stripes alone is only ~3:1. */}
        <span className="rounded bg-wood-dark px-1 leading-4">Basket</span>
      </span>
      <span
        key={count}
        className="absolute -top-1 -right-1 grid size-6 place-items-center rounded-full border-2 border-surface bg-badge text-xs font-bold text-white motion-safe:animate-pop"
      >
        {count > 99 ? "99+" : count}
        <span className="sr-only">{count === 1 ? " item" : " items"}</span>
      </span>
    </Link>
  );
}

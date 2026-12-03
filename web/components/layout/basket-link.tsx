"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useCartCount } from "@/hooks/use-cart";
import { useIsAuthPath } from "./hide-on-auth";

/**
 * The woven basket with its count; the badge pops when the count changes. The accessible name
 * is built from the visible text ("Basket 2 items") so voice control users can say what they see.
 */
export function BasketLink({ className = "", tall = false }: { className?: string; tall?: boolean }) {
  const { data: count = 0 } = useCartCount();
  return (
    <Link href="/cart" className={`relative grid min-h-11 min-w-11 place-items-center ${className}`} data-testid="basket-link">
      <span
        className={`woven relative grid place-items-center rounded-t-lg rounded-b-2xl border-[0.1875rem] border-wood-dark font-bold text-on-wood ${tall ? "h-12 w-16" : "h-9 w-16"} text-[0.7rem] tracking-tight`}
      >
        <span aria-hidden className={`absolute -top-3 h-3 rounded-t-full border-[0.1875rem] border-b-0 border-wood-dark inset-x-3`} />
        {/* Solid strip behind the word: cream on the woven stripes alone is only ~3:1. */}
        <span className={`rounded bg-wood-dark leading-4 px-1`}>Basket</span>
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

const DESKTOP = "(min-width: 64rem)";

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const isDesktop = () => window.matchMedia(DESKTOP).matches;

/**
 * Only one basket exists at a time (tests find it by test id): in the header on a desktop, where
 * there are no phone tabs, and floating at the bottom right on phones and tablets. The server
 * renders the header one; the CSS hides it below lg until the client swaps them.
 */
function useDesktop() {
  return useSyncExternalStore(subscribeDesktop, isDesktop, () => true);
}

export function HeaderBasket() {
  if (!useDesktop()) return null;
  return (
    <div className="hidden lg:block">
      <BasketLink />
    </div>
  );
}

/** Floating at the bottom right above the phone tabs; not on the basket or checkout pages. */
export function FloatingBasket() {
  const pathname = usePathname();
  const desktop = useDesktop();
  const onAuthPage = useIsAuthPath();
  if (desktop || onAuthPage || pathname.startsWith("/cart") || pathname.startsWith("/checkout")) return null;
  return (
    <div className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 drop-shadow-[0_0.25rem_0.5rem_rgb(11_31_51/0.25)] lg:hidden">
      <BasketLink tall className="transition-transform motion-safe:active:scale-95" />
    </div>
  );
}

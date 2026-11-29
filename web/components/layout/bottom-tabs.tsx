"use client";

import { Heart, LayoutGrid, ShoppingBasket, Store, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCartCount } from "@/hooks/use-cart";

const TABS: { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean }[] = [
  { href: "/", label: "Market", icon: Store, match: (p) => p === "/" || p.startsWith("/product") || p.startsWith("/shop") || p.startsWith("/search") || p.startsWith("/products") },
  { href: "/categories", label: "Categories", icon: LayoutGrid, match: (p) => p.startsWith("/categories") },
  { href: "/cart", label: "Basket", icon: ShoppingBasket, match: (p) => p.startsWith("/cart") || p.startsWith("/checkout") },
  { href: "/wishlist", label: "Wishlist", icon: Heart, match: (p) => p.startsWith("/wishlist") },
  { href: "/account", label: "Account", icon: UserRound, match: (p) => p.startsWith("/account") || p.startsWith("/orders") || p.startsWith("/login") },
];

/** Phone and tablet navigation, the same five tabs as the app. Desktop uses the header. */
export function BottomTabs() {
  const pathname = usePathname();
  const { data: count = 0 } = useCartCount();

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-awning bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? "text-awning-deep" : "text-ink-soft"}`}
              >
                <Icon aria-hidden className="size-6" strokeWidth={active ? 2.5 : 2} />
                {label}
                {href === "/cart" && count > 0 && (
                  <span className="absolute top-1 left-1/2 ml-2 grid min-w-5 place-items-center rounded-full bg-badge px-1 text-[0.7rem] leading-5 text-white">
                    {count > 99 ? "99+" : count}
                    <span className="sr-only"> items</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

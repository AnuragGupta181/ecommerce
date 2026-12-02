"use client";

import { Heart, LayoutGrid, Store, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const TABS: { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean }[] = [
  { href: "/", label: "Market", icon: Store, match: (p) => p === "/" || p.startsWith("/product") || p.startsWith("/shop") || p.startsWith("/search") || p.startsWith("/products") },
  { href: "/categories", label: "Categories", icon: LayoutGrid, match: (p) => p.startsWith("/categories") },
  { href: "/wishlist", label: "Wishlist", icon: Heart, match: (p) => p.startsWith("/wishlist") },
  { href: "/account", label: "Account", icon: UserRound, match: (p) => p.startsWith("/account") || p.startsWith("/orders") || p.startsWith("/login") },
];

/**
 * Phone and tablet navigation. The basket is not a tab: it floats at the bottom right
 * (FloatingBasket). A tapped tab redraws its icon line by line and pops; the active one sits
 * on a soft pill. Desktop uses the header instead.
 */
export function BottomTabs() {
  const pathname = usePathname();
  // Bumped on every tap so the redraw replays even when the tab is already active.
  const [taps, setTaps] = useState<Record<string, number>>({});

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-awning bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => setTaps((prev) => ({ ...prev, [href]: (prev[href] ?? 0) + 1 }))}
                className={`group flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors ${active ? "text-awning-deep" : "text-ink-soft"}`}
              >
                <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-300 ${active ? "bg-cream" : "group-hover:bg-cream/60"}`}>
                  <Icon key={`${pathname}-${taps[href] ?? 0}`} aria-hidden className={`size-5 ${active ? "tab-icon-draw" : ""}`} strokeWidth={active ? 2.5 : 2} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

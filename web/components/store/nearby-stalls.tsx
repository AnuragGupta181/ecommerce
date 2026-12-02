"use client";

import { Pause, Play, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatINR } from "@/lib/format";
import { formatDistance } from "@/lib/geo";
import type { Shop } from "@/lib/types";

const STEP_MS = 3500;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

/**
 * Nearby shops as one slim row that moves on by itself. It stops while the shopper points at,
 * focuses or touches it, has a pause button (WCAG 2.2.2), and never moves under reduced motion.
 */
export function NearbyStalls({ shops }: { shops: Shop[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const reduced = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);

  useEffect(() => {
    if (paused || hovering || reduced) return;
    const id = window.setInterval(() => {
      const el = track.current;
      if (!el || el.scrollWidth <= el.clientWidth) return;
      const item = el.firstElementChild as HTMLElement | null;
      const step = (item?.offsetWidth ?? 200) + 8;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + step, behavior: "smooth" });
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [paused, hovering, reduced]);

  if (shops.length === 0) return null;

  return (
    <section aria-labelledby="stalls-title">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h2 id="stalls-title" className="font-display text-lg leading-tight font-bold text-ink">
          Stalls near you
        </h2>
        {!reduced && shops.length > 1 && (
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? "Play shop carousel" : "Pause shop carousel"}
            className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-cream"
          >
            {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
          </button>
        )}
      </div>
      <ul
        ref={track}
        onPointerEnter={() => setHovering(true)}
        onPointerLeave={() => setHovering(false)}
        onFocus={() => setHovering(true)}
        onBlur={() => setHovering(false)}
        onTouchStart={() => setHovering(true)}
        className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
      >
        {shops.map((shop) => {
          const ok = shop.isOpen && shop.deliverable;
          const status = !shop.deliverable
            ? "Too far to deliver"
            : shop.isOpen
              ? shop.deliveryFee === 0
                ? "Open · Free delivery"
                : `Open · ${formatINR(shop.deliveryFee)} delivery`
              : (shop.statusMessage ?? "Closed now");
          return (
            <li key={shop.branchId} className="w-[13.5rem] shrink-0 snap-start">
              <Link href={`/shop/${shop.vendorSlug}`} className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5 hover:border-awning">
                <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-cream">
                  {shop.logoUrl ? <Image src={shop.logoUrl} alt="" fill sizes="40px" className="object-cover" /> : <Store aria-hidden className="size-5 text-awning" />}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-semibold text-ink">{shop.vendorName}</span>
                  <span className="block truncate text-xs text-ink-soft">{[shop.branchName, formatDistance(shop.distanceKm)].filter(Boolean).join(" · ")}</span>
                  <span className={`block truncate text-xs font-semibold ${ok ? "text-leaf" : "text-danger"}`}>{status}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

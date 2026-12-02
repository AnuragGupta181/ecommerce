"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { formatINR } from "@/lib/format";
import type { Plan } from "@/lib/types";

const FIRST_ROW = 8;

/**
 * Daily delivery plans (milk, bread...), same as the app's "Daily essentials". One swipeable row
 * first; "View more" opens every plan as a grid, so the section stays short until asked.
 */
export function DailyEssentials({ plans }: { plans: Plan[] }) {
  const [expanded, setExpanded] = useState(false);
  if (plans.length === 0) return null;
  const shown = expanded ? plans : plans.slice(0, FIRST_ROW);
  const hasMore = plans.length > 2;

  return (
    <section aria-labelledby="daily-title">
      <div className="mb-1.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 id="daily-title" className="font-display text-lg leading-tight font-bold text-ink">
            Daily essentials
          </h2>
          <p className="truncate text-xs text-ink-soft">Subscribe once, get it at your door every morning.</p>
        </div>
        {hasMore && (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls="daily-list"
            className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-awning-deep hover:underline"
          >
            {expanded ? "View less" : "View more"}
            {expanded ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
          </button>
        )}
      </div>
      <ul id="daily-list" className={expanded ? "grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" : "flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"}>
        {shown.map((plan) => {
          const cheapest = Math.min(...plan.prices.map((price) => price.pricePerDelivery));
          return (
            <li key={plan.id} className={expanded ? "" : "w-[15rem] shrink-0 snap-start"}>
              <Link href={`/plans/${plan.id}`} className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5 hover:border-awning">
                <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-cream">
                  {plan.product.imageUrl && <Image src={plan.product.imageUrl} alt="" fill sizes="48px" className="object-contain p-1" />}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-semibold text-ink">{plan.name}</span>
                  <span className="block truncate text-xs text-ink-soft">
                    {plan.quantityPerDelivery} × {plan.product.variantLabel} · {plan.shop.vendorName}
                  </span>
                  <span className="block text-xs text-ink">
                    from <strong className="font-display text-sm">{Number.isFinite(cheapest) ? formatINR(cheapest) : "—"}</strong>/day
                    {plan.isFull && <span className="ml-1.5 font-semibold text-danger">Full</span>}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

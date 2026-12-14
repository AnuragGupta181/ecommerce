import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { SignTitle } from "@/components/market/decor";
import { FIRST_ROW } from "@/components/product/first-row";
import { ProductCrate } from "@/components/product/product-crate";
import type { ProductCard } from "@/lib/types";

/**
 * The home page's product rail. On a phone it is one swipeable row with two cards in view and a
 * slice of the third, so it reads as "there is more"; from a laptop up it wraps into 5 or 6 columns.
 */
export function HomeShelf({ title, items, href, first = false }: { title: string; items: ProductCard[]; href?: string; first?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <SignTitle className="min-w-0">{title}</SignTitle>
        {href && (
          <Link href={href} className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-awning-deep hover:underline">
            View all
            <span className="sr-only"> in {title}</span>
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      <ul className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:grid lg:grid-cols-5 lg:overflow-visible xl:grid-cols-6 lg:[&>li:nth-child(n+11)]:hidden xl:[&>li:nth-child(n+11)]:block">
        {items.slice(0, 12).map((product, index) => (
          <li key={product.id} className="w-[calc((100%-1rem)/2.25)] min-w-0 shrink-0 snap-start sm:w-[calc((100%-1.5rem)/3.25)] md:w-[calc((100%-2rem)/4.25)] lg:w-auto">
            <ProductCrate product={product} index={index} priority={first && index < 2} eager={first && index < FIRST_ROW} compact />
          </li>
        ))}
      </ul>
    </section>
  );
}

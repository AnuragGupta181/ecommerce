import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FIRST_ROW } from "@/components/product/first-row";
import { ProductCrate } from "@/components/product/product-crate";
import { formatINR } from "@/lib/format";
import { listingHref } from "@/lib/listing";
import type { CategoryNode, Plan, ProductCard } from "@/lib/types";

/** Section heading as on the home page: small tan bar, then a compact bold title. */
export function SectionTitle({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-1.5 font-display text-lg leading-tight font-bold text-ink">
      <span aria-hidden className="h-[0.85em] w-1 shrink-0 rounded-full bg-sprout" />
      {children}
    </h2>
  );
}

function SectionHeading({ title, href, linkLabel = "See all" }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <SectionTitle>{title}</SectionTitle>
      {href && (
        <Link href={href} className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-awning-deep hover:underline">
          {linkLabel}
          <span className="sr-only"> in {title}</span>
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      )}
    </div>
  );
}

/** Top-level categories as one swipeable row of round baskets; on a wide screen they all fit. */
export function CategoryBaskets({ categories }: { categories: CategoryNode[] }) {
  const top = categories.filter((category) => !category.parentId);
  if (top.length === 0) return null;
  return (
    <section aria-labelledby="browse-title">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h2 id="browse-title" className="font-display text-lg leading-tight font-bold text-ink">
          Browse the market
        </h2>
        <Link href="/categories" className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-awning-deep hover:underline">
          All categories
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <ul className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none]">
        {top.slice(0, 16).map((category) => (
          <li key={category.id} className="w-[4.75rem] shrink-0">
            <Link href={listingHref({ category: category.slug }, category.name)} className="group flex flex-col items-center gap-1 rounded-xl p-0.5 text-center">
              <span className="relative grid size-14 place-items-center overflow-hidden rounded-full border-2 border-wood-dark bg-cream transition-transform motion-safe:group-hover:-translate-y-0.5">
                {category.imageUrl ? (
                  <Image src={category.imageUrl} alt="" fill sizes="56px" className="object-cover" />
                ) : (
                  <span aria-hidden className="font-display text-xl font-bold text-wood">
                    {category.name.slice(0, 1)}
                  </span>
                )}
              </span>
              <span className="line-clamp-2 text-xs leading-tight font-semibold text-ink">{category.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A titled row of product cards, used by the search landing and the product page. */
export function ProductShelf({ title, items, href, first = false }: { title: string; items: ProductCard[]; href?: string; first?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <SectionHeading title={title} href={href} linkLabel="See everything" />
      <ul className="grid grid-crates gap-2 sm:gap-3">
        {items.slice(0, 10).map((product, index) => (
          <li key={product.id} className="min-w-0">
            <ProductCrate product={product} index={index} priority={first && index < 2} eager={first && index < FIRST_ROW} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Daily delivery plans (milk, bread…), same as the app's "Daily essentials". */
export function DailyEssentials({ plans }: { plans: Plan[] }) {
  if (plans.length === 0) return null;
  return (
    <section>
      <SectionHeading title="Daily essentials" />
      <p className="-mt-1 mb-2 text-sm text-ink-soft">Subscribe once, get it at your door every morning.</p>
      <ul className="grid grid-cards gap-2 sm:gap-3">
        {plans.map((plan) => {
          const cheapest = Math.min(...plan.prices.map((price) => price.pricePerDelivery));
          return (
            <li key={plan.id}>
              <Link href={`/plans/${plan.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5 hover:border-awning">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-page">
                  {plan.product.imageUrl && <Image src={plan.product.imageUrl} alt="" fill sizes="64px" className="object-contain p-1" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{plan.name}</span>
                  <span className="block truncate text-sm text-ink-soft">
                    {plan.quantityPerDelivery} × {plan.product.variantLabel} · {plan.shop.vendorName}
                  </span>
                  <span className="block text-sm">
                    from <strong className="font-display text-base">{Number.isFinite(cheapest) ? formatINR(cheapest) : "—"}</strong>/day
                    {plan.isFull && <span className="ml-2 font-semibold text-danger">Full</span>}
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

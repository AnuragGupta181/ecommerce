import { ArrowRight, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { HangingSign, Shelf } from "@/components/market/decor";
import { ProductCrate } from "@/components/product/product-crate";
import { formatINR } from "@/lib/format";
import { formatDistance } from "@/lib/geo";
import { listingHref } from "@/lib/listing";
import type { CategoryNode, Plan, ProductCard, Shop } from "@/lib/types";

function SectionHeading({ title, href, linkLabel = "See all" }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="font-display text-2xl leading-tight font-bold text-ink">{title}</h2>
      {href && (
        <Link href={href} className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold text-awning-deep hover:underline">
          {linkLabel}
          <span className="sr-only"> in {title}</span>
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      )}
    </div>
  );
}

/** Top-level categories as baskets on the ground in front of the stall. */
export function CategoryBaskets({ categories }: { categories: CategoryNode[] }) {
  const top = categories.filter((category) => !category.parentId);
  if (top.length === 0) return null;
  return (
    <section>
      <SectionHeading title="Browse the market" href="/categories" linkLabel="All categories" />
      <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6 lg:grid-cols-8">
        {top.slice(0, 16).map((category) => (
          <li key={category.id}>
            <Link href={listingHref({ category: category.slug }, category.name)} className="group flex flex-col items-center gap-1.5 rounded-xl p-1 text-center">
              <span className="relative grid aspect-square w-full max-w-24 place-items-center overflow-hidden rounded-full border-[3px] border-wood-dark bg-cream transition-transform motion-safe:group-hover:-translate-y-0.5">
                {category.imageUrl ? (
                  <Image src={category.imageUrl} alt="" fill sizes="96px" className="object-cover" />
                ) : (
                  <span aria-hidden className="font-display text-2xl font-bold text-wood">
                    {category.name.slice(0, 1)}
                  </span>
                )}
              </span>
              <span className="line-clamp-2 text-sm leading-tight font-semibold text-ink">{category.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Each nearby shop is a stall with its own little awning. */
export function NearbyStalls({ shops }: { shops: Shop[] }) {
  if (shops.length === 0) return null;
  return (
    <section>
      <SectionHeading title="Stalls near you" />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shops.slice(0, 6).map((shop) => (
          <li key={shop.branchId}>
            <Link href={`/shop/${shop.vendorSlug}`} className="block overflow-hidden rounded-2xl border-2 border-wood-dark bg-surface hover:shadow-crate">
              <div aria-hidden className="awning-stripes h-3 [--stripes:10]" />
              <div className="flex items-center gap-3 p-3">
                <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-line bg-cream">
                  {shop.logoUrl ? <Image src={shop.logoUrl} alt="" fill sizes="56px" className="object-cover" /> : <Store aria-hidden className="size-6 text-wood" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-lg font-bold">{shop.vendorName}</span>
                  <span className="block truncate text-sm text-ink-soft">
                    {[shop.branchName, formatDistance(shop.distanceKm)].filter(Boolean).join(" · ")}
                  </span>
                  <span className={`mt-0.5 block text-sm font-semibold ${shop.isOpen && shop.deliverable ? "text-leaf" : "text-danger"}`}>
                    {!shop.deliverable ? "Too far to deliver" : shop.isOpen ? (shop.deliveryFee === 0 ? "Open · Free delivery" : `Open · Delivery ${formatINR(shop.deliveryFee)}`) : (shop.statusMessage ?? "Closed now")}
                  </span>
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A themed shelf of products under a hanging sign: the MarketStall layout, with real stock. */
export function ProductShelf({ title, items, href, first = false }: { title: string; items: ProductCard[]; href?: string; first?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <HangingSign swing={first}>{title}</HangingSign>
      <Shelf className="mt-3">
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
          {items.slice(0, 10).map((product, index) => (
            <li key={product.id} className="min-w-0">
              <ProductCrate product={product} index={index} priority={first && index < 2} />
            </li>
          ))}
        </ul>
      </Shelf>
      {href && (
        <div className="mt-2 flex justify-end">
          <Link href={href} className="flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold text-awning-deep hover:underline">
            See everything on this shelf
            <span className="sr-only">: {title}</span>
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      )}
    </section>
  );
}

/** Daily delivery plans (milk, bread…), same as the app's "Daily essentials". */
export function DailyEssentials({ plans }: { plans: Plan[] }) {
  if (plans.length === 0) return null;
  return (
    <section>
      <SectionHeading title="Daily essentials" />
      <p className="-mt-2 mb-3 text-ink-soft">Subscribe once, get it at your door every morning.</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const cheapest = Math.min(...plan.prices.map((price) => price.pricePerDelivery));
          return (
            <li key={plan.id}>
              <Link href={`/plans/${plan.id}`} className="flex items-center gap-3 rounded-2xl border-2 border-line bg-surface p-3 hover:border-wood">
                <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-cream">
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

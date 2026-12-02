import { Check, SlidersHorizontal, Star, X } from "lucide-react";
import Link from "next/link";
import { formatINR } from "@/lib/format";
import { DISCOUNT_OPTIONS, PRICE_BANDS, RATING_OPTIONS, SORTS, activeFilterCount, withFilter, type ListingQuery } from "@/lib/listing";
import type { Facets } from "@/lib/types";

type Current = ListingQuery & { title?: string };

function Option({ href, selected, children }: { href: string; selected: boolean; children: React.ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${selected ? "border-awning bg-awning text-awning-ink" : "border-line bg-surface text-ink hover:border-awning"}`}
      >
        {selected && <Check aria-hidden className="size-4 shrink-0" />}
        <span className="min-w-0">{children}</span>
      </Link>
    </li>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-display text-base font-bold text-ink">{title}</legend>
      <ul className="flex flex-wrap gap-1.5">{children}</ul>
    </fieldset>
  );
}

/** Every filter is a link to the filtered URL: works without JavaScript and survives a refresh. */
function FilterGroups({ current, facets }: { current: Current; facets: Facets | null }) {
  const brands = new Set(current.brand?.split(",").filter(Boolean));
  const toggleBrand = (slug: string) => {
    const next = new Set(brands);
    if (next.has(slug)) next.delete(slug);
    else next.add(slug);
    return withFilter(current, { brand: [...next].join(",") || undefined });
  };
  return (
    <div className="space-y-4">
      <Group title="Price">
        {PRICE_BANDS.map((band) => {
          const min = "min" in band ? band.min : undefined;
          const max = "max" in band ? band.max : undefined;
          const selected = current.minPrice === min && current.maxPrice === max;
          return (
            <Option key={band.label} selected={selected} href={withFilter(current, { minPrice: selected ? undefined : min, maxPrice: selected ? undefined : max })}>
              {band.label}
            </Option>
          );
        })}
      </Group>
      {facets && facets.brands.length > 0 && (
        <Group title="Brand">
          {facets.brands.slice(0, 20).map((brand) => (
            <Option key={brand.slug} selected={brands.has(brand.slug)} href={toggleBrand(brand.slug)}>
              {brand.name} <span className="font-normal opacity-80">({brand.count})</span>
            </Option>
          ))}
        </Group>
      )}
      <Group title="Customer rating">
        {RATING_OPTIONS.map((rating) => (
          <Option key={rating} selected={current.rating === rating} href={withFilter(current, { rating: current.rating === rating ? undefined : rating })}>
            {rating}
            <Star aria-hidden className="mx-0.5 inline size-3.5 align-[-0.125rem]" fill="currentColor" />
            <span className="sr-only"> stars</span> &amp; above
          </Option>
        ))}
      </Group>
      <Group title="Discount">
        {DISCOUNT_OPTIONS.map((discount) => (
          <Option key={discount} selected={current.discount === discount} href={withFilter(current, { discount: current.discount === discount ? undefined : discount })}>
            {discount}% or more
          </Option>
        ))}
      </Group>
      <Group title="Availability">
        <Option selected={!!current.inStock} href={withFilter(current, { inStock: current.inStock ? undefined : true })}>
          In stock only
        </Option>
      </Group>
      {facets && facets.price.max > 0 && (
        <p className="text-sm text-muted">
          Prices here run from {formatINR(facets.price.min)} to {formatINR(facets.price.max)}.
        </p>
      )}
    </div>
  );
}

function SortLinks({ current }: { current: Current }) {
  const active = current.sort ?? "relevance";
  return (
    <ul className="flex flex-wrap gap-1.5">
      {SORTS.map((sort) => (
        <Option key={sort.value} selected={active === sort.value} href={withFilter(current, { sort: sort.value === "relevance" ? undefined : sort.value })}>
          {sort.label}
        </Option>
      ))}
    </ul>
  );
}


const summaryClass =
  "flex min-h-11 list-none items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden";

/** Phones and tablets: "Filters" and "Sort" disclosures above the shelf (native <details>, no JS). */
export function MobileListingControls({ current, facets }: { current: Current; facets: Facets | null }) {
  const count = activeFilterCount(current);
  return (
    <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:hidden">
      <details>
        <summary className={summaryClass}>
          <SlidersHorizontal aria-hidden className="size-4" /> Filters{count > 0 ? ` (${count})` : ""}
        </summary>
        <div className="mt-1.5 rounded-xl border border-line bg-surface p-3">
          <FilterGroups current={current} facets={facets} />
        </div>
      </details>
      <details>
        <summary className={summaryClass}>Sort: {SORTS.find((s) => s.value === (current.sort ?? "relevance"))?.label}</summary>
        <div className="mt-1.5 rounded-xl border border-line bg-surface p-3">
          <SortLinks current={current} />
        </div>
      </details>
    </div>
  );
}

/** Desktop sidebar with sort and every filter visible. */
export function ListingSidebar({ current, facets }: { current: Current; facets: Facets | null }) {
  return (
    <aside aria-label="Sort and filters" className="hidden lg:block">
      <div className="sticky top-36 max-h-[calc(100dvh-10rem)] space-y-5 overflow-y-auto rounded-xl border border-line bg-surface p-3.5">
        <div>
          <h2 className="mb-1.5 font-display text-base font-bold text-ink">Sort by</h2>
          <SortLinks current={current} />
        </div>
        <FilterGroups current={current} facets={facets} />
      </div>
    </aside>
  );
}

export function ClearFilters({ current }: { current: Current }) {
  const count = activeFilterCount(current);
  if (count === 0) return null;
  return (
    <p className="mb-2">
      <Link
        href={withFilter(current, { brand: undefined, minPrice: undefined, maxPrice: undefined, rating: undefined, discount: undefined, inStock: undefined })}
        className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-awning-deep hover:underline"
      >
        <X aria-hidden className="size-4" /> Clear {count} {count === 1 ? "filter" : "filters"}
      </Link>
    </p>
  );
}

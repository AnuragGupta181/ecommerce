import type { Banner } from "./types";

/** Same filters the app's listing screen takes (mobile hooks/use-catalog.ts ListingQuery). */
export type ListingQuery = {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  rating?: number;
  discount?: number;
  inStock?: boolean;
  sort?: string;
  ids?: string;
  /** One shop's items at its own prices. */
  vendor?: string;
};

export const LISTING_KEYS = ["q", "category", "brand", "minPrice", "maxPrice", "rating", "discount", "inStock", "sort", "ids", "vendor"] as const;

type Raw = Partial<Record<string, string | number | boolean | undefined>>;

/** A category's own landing page: the one indexable URL for it. */
export function categoryHref(slug: string): string {
  return `/category/${encodeURIComponent(slug)}`;
}

/** A category alone gets its clean landing page; any other filter needs the generic listing. */
export function listingHref(query: Raw, title?: string): string {
  const keys = LISTING_KEYS.filter((key) => query[key] !== undefined && query[key] !== "" && query[key] !== false);
  if (keys.length === 1 && keys[0] === "category") return categoryHref(String(query.category));
  const params = new URLSearchParams();
  for (const key of LISTING_KEYS) {
    const value = query[key];
    if (value !== undefined && value !== "" && value !== false) params.set(key, String(value));
  }
  if (title) params.set("title", title);
  const search = params.toString();
  return `/products${search ? `?${search}` : ""}`;
}

/** URL search params back into a typed query; junk numbers are dropped, not sent. */
export function parseListing(params: Record<string, string | string[] | undefined>): ListingQuery {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) || undefined;
  };
  const num = (key: string) => {
    const value = Number(one(key));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  };
  return {
    q: one("q"),
    category: one("category"),
    brand: one("brand"),
    minPrice: num("minPrice"),
    maxPrice: num("maxPrice"),
    rating: num("rating"),
    discount: num("discount"),
    inStock: one("inStock") === "true" || undefined,
    sort: one("sort"),
    ids: one("ids"),
    vendor: one("vendor"),
  };
}

/**
 * Where an old category listing (`/products?category=x`, optionally with `title`) now lives, or
 * null when the URL carries anything else and stays a filtered listing.
 */
export function legacyCategoryTarget(search: URLSearchParams): string | null {
  const category = search.get("category");
  if (!category) return null;
  for (const key of search.keys()) if (key !== "category" && key !== "title") return null;
  return categoryHref(category);
}

export type BannerLink = { href: string; external: boolean } | null;

/** Where a banner leads; external links only over http(s). */
export function bannerHref(banner: Banner): BannerLink {
  const value = banner.linkValue?.trim();
  if (!value) return null;
  switch (banner.linkType) {
    case "PRODUCT":
      return { href: `/product/${encodeURIComponent(value)}`, external: false };
    case "CATEGORY":
      return { href: listingHref({ category: value }, banner.title), external: false };
    case "SEARCH":
      return { href: listingHref({ q: value }, value), external: false };
    case "URL":
      return /^https?:\/\//i.test(value) ? { href: value, external: true } : null;
    default:
      return null;
  }
}

/** Same choices as the app's sort and filter sheets (mobile components/product/listing-sheets.tsx). */
export const SORTS = [
  { value: "relevance", label: "Relevance" },
  { value: "popular", label: "Popularity" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "newest", label: "Newest first" },
  { value: "discount", label: "Discount" },
  { value: "rating", label: "Customer rating" },
] as const;

/** Paise boundaries; labels are rupees. */
export const PRICE_BANDS = [
  { label: "Under ₹500", max: 50_000 },
  { label: "₹500 – ₹1,000", min: 50_000, max: 100_000 },
  { label: "₹1,000 – ₹5,000", min: 100_000, max: 500_000 },
  { label: "Over ₹5,000", min: 500_000 },
] as const;

export const RATING_OPTIONS = [4, 3] as const;
export const DISCOUNT_OPTIONS = [10, 20, 30, 50] as const;

export const PAGE_SIZE = 24;

/**
 * The listing URL with one filter changed (or removed with `undefined`). Changing any filter goes
 * back to page 1; the page title travels along.
 */
export function withFilter(current: ListingQuery & { title?: string }, changes: Partial<Record<keyof ListingQuery, string | number | boolean | undefined>>): string {
  const next: Raw = { ...current, ...changes };
  return listingHref(next, current.title);
}

export function pageHref(current: ListingQuery & { title?: string }, page: number): string {
  const base = listingHref(current as Raw, current.title);
  if (page <= 1) return base;
  return `${base}${base.includes("?") ? "&" : "?"}page=${page}`;
}

/** How many filters (not sort or search) are on, for the "Filters (2)" button. */
export function activeFilterCount(query: ListingQuery): number {
  return [query.brand, query.minPrice ?? query.maxPrice, query.rating, query.discount, query.inStock].filter((value) => value !== undefined && value !== "").length;
}

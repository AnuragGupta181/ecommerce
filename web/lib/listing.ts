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

export function listingHref(query: Raw, title?: string): string {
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

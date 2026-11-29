import { bannerHref, listingHref, parseListing } from "@/lib/listing";
import type { Banner } from "@/lib/types";

const banner = (linkType: Banner["linkType"], linkValue: string | null): Banner => ({ id: "b", title: "Fresh dairy", subtitle: null, imageUrl: "x", linkType, linkValue });

describe("listing links", () => {
  it("builds a listing URL from filters, skipping empty ones", () => {
    expect(listingHref({ category: "dairy", inStock: true, q: "", sort: undefined }, "Dairy")).toBe("/products?category=dairy&inStock=true&title=Dairy");
    expect(listingHref({})).toBe("/products");
    expect(listingHref({ unknown: "x" })).toBe("/products");
  });

  it("parses URL params back, dropping junk", () => {
    expect(parseListing({ category: "dairy", minPrice: "abc", maxPrice: "50000", inStock: "true", rating: ["4", "2"] })).toEqual({
      q: undefined,
      category: "dairy",
      brand: undefined,
      minPrice: undefined,
      maxPrice: 50000,
      rating: 4,
      discount: undefined,
      inStock: true,
      sort: undefined,
      ids: undefined,
      vendor: undefined,
    });
  });

  it("routes banners like the app does", () => {
    expect(bannerHref(banner("PRODUCT", "amul-milk"))).toEqual({ href: "/product/amul-milk", external: false });
    expect(bannerHref(banner("CATEGORY", "dairy"))?.href).toBe("/products?category=dairy&title=Fresh+dairy");
    expect(bannerHref(banner("SEARCH", "paneer"))?.href).toBe("/products?q=paneer&title=paneer");
    expect(bannerHref(banner("URL", "https://example.com/offer"))).toEqual({ href: "https://example.com/offer", external: true });
  });

  it("refuses dead or unsafe banner links", () => {
    expect(bannerHref(banner("NONE", "x"))).toBeNull();
    expect(bannerHref(banner("PRODUCT", null))).toBeNull();
    expect(bannerHref(banner("URL", "javascript:alert(1)"))).toBeNull();
  });
});

describe("listing filters", () => {
  const current = { category: "dairy", sort: "price_asc", title: "Dairy" };

  it("changes one filter and keeps the rest and the title", async () => {
    const { withFilter } = await import("@/lib/listing");
    expect(withFilter(current, { rating: 4 })).toBe("/products?category=dairy&rating=4&sort=price_asc&title=Dairy");
    expect(withFilter({ ...current, rating: 4 }, { rating: undefined })).toBe("/products?category=dairy&sort=price_asc&title=Dairy");
  });

  it("builds page links, page 1 being the plain listing", async () => {
    const { pageHref } = await import("@/lib/listing");
    expect(pageHref(current, 1)).toBe("/products?category=dairy&sort=price_asc&title=Dairy");
    expect(pageHref(current, 3)).toBe("/products?category=dairy&sort=price_asc&title=Dairy&page=3");
    expect(pageHref({}, 2)).toBe("/products?page=2");
  });

  it("counts active filters, not search or sort", async () => {
    const { activeFilterCount } = await import("@/lib/listing");
    expect(activeFilterCount({ q: "milk", sort: "rating" })).toBe(0);
    expect(activeFilterCount({ brand: "amul,mother-dairy", minPrice: 50_000, maxPrice: 100_000, inStock: true })).toBe(3);
  });
});

import { bannerHref, categoryHref, legacyCategoryTarget, listingHref, pageHref, parseListing } from "@/lib/listing";
import type { Banner } from "@/lib/types";

const banner = (linkType: Banner["linkType"], linkValue: string | null): Banner => ({ id: "b", title: "Fresh dairy", subtitle: null, imageUrl: "x", linkType, linkValue });

describe("listing links", () => {
  it("builds a listing URL from filters, skipping empty ones", () => {
    expect(listingHref({ category: "dairy", inStock: true, q: "", sort: undefined }, "Dairy")).toBe("/products?category=dairy&inStock=true&title=Dairy");
    expect(listingHref({})).toBe("/products");
    expect(listingHref({ unknown: "x" })).toBe("/products");
  });

  it("sends a category on its own to its clean landing page", () => {
    expect(categoryHref("fruits & veg")).toBe("/category/fruits%20%26%20veg");
    expect(listingHref({ category: "dairy" }, "Dairy")).toBe("/category/dairy");
    expect(listingHref({ category: "dairy", q: "", inStock: false })).toBe("/category/dairy");
    expect(pageHref({ category: "dairy", title: "Dairy" }, 1)).toBe("/category/dairy");
    expect(pageHref({ category: "dairy", title: "Dairy" }, 2)).toBe("/category/dairy?page=2");
  });

  it("redirects only old URLs that were a bare category listing", () => {
    expect(legacyCategoryTarget(new URLSearchParams("category=dairy&title=Fresh+dairy"))).toBe("/category/dairy");
    expect(legacyCategoryTarget(new URLSearchParams("category=dairy"))).toBe("/category/dairy");
    expect(legacyCategoryTarget(new URLSearchParams("category=dairy&sort=price_asc"))).toBeNull();
    expect(legacyCategoryTarget(new URLSearchParams("category=dairy&page=2"))).toBeNull();
    expect(legacyCategoryTarget(new URLSearchParams("q=milk"))).toBeNull();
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
    expect(bannerHref(banner("CATEGORY", "dairy"))?.href).toBe("/category/dairy");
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

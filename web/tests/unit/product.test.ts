import { buyNowHref, selectOffer, shopLabel, shopMeta } from "@/lib/product";
import type { OfferLabel, ProductDetail, Shop, ShopOffer } from "@/lib/types";

const shop = (overrides: Partial<Shop> = {}): Shop => ({
  branchId: "b1",
  branchName: "Main",
  vendorId: "v1",
  vendorSlug: "sharma",
  vendorName: "Sharma Dairy",
  logoUrl: null,
  isOpen: true,
  statusMessage: null,
  distanceKm: 1.24,
  deliveryFee: 1500,
  freeDeliveryAbove: null,
  deliverable: true,
  ...overrides,
});

const offer = (listingId: string, label: OfferLabel, price: number, stockLeft: number | null = null): ShopOffer => ({
  listingId,
  variantId: "v1",
  price,
  mrp: 6000,
  discountPercent: Math.round(((6000 - price) / 6000) * 100),
  limitedOffer: null,
  inStock: label !== "OUT_OF_STOCK",
  stockLeft,
  label,
  shop: shop({ branchId: `branch-${listingId}` }),
});

type Variant = ProductDetail["variants"][number];
const variant = (id: string, inStock: boolean, offers?: ShopOffer[]): Variant => ({ id, sku: id, label: id, attributes: {}, mrp: 6000, price: 5400, inStock, stock: null, offers });

describe("selectOffer (same rules as the app's product screen)", () => {
  it("defaults to the first in-stock variant and the server's best available offer", () => {
    const product = { variants: [variant("small", false), variant("large", true, [offer("closed", "CLOSED", 4000), offer("open", "AVAILABLE", 5000)])] };
    const selection = selectOffer(product);
    expect(selection.variant?.id).toBe("large");
    expect(selection.offer?.listingId).toBe("open");
    expect(selection.shown).toEqual({ price: 5000, mrp: 6000 });
    expect(selection.buyable).toBe(true);
  });

  it("honours the shopper's shop choice only while that shop can sell", () => {
    const offers = [offer("a", "AVAILABLE", 5000), offer("b", "AVAILABLE", 5200), offer("c", "TOO_FAR", 4000)];
    const product = { variants: [variant("one", true, offers)] };
    expect(selectOffer(product, "one", "b").offer?.listingId).toBe("b");
    expect(selectOffer(product, "one", "c").offer?.listingId).toBe("a");
  });

  it("explains why nothing can be bought", () => {
    expect(selectOffer({ variants: [variant("one", true, [offer("x", "CLOSED", 5000)])] }).unavailableReason).toBe("Shop closed right now");
    expect(selectOffer({ variants: [variant("one", true, [offer("x", "TOO_FAR", 5000)])] }).unavailableReason).toBe("No shop delivers here yet");
    expect(selectOffer({ variants: [variant("one", false)] }).unavailableReason).toBe("Out of stock");
  });

  it("flags low stock only when it can actually be bought", () => {
    expect(selectOffer({ variants: [variant("one", true, [offer("x", "AVAILABLE", 5000, 3)])] }).lowStock).toBe(3);
    expect(selectOffer({ variants: [variant("one", true, [offer("x", "AVAILABLE", 5000, 12)])] }).lowStock).toBeNull();
  });

  it("falls back to the variant's own price and discount without shop offers", () => {
    const selection = selectOffer({ variants: [variant("one", true)] });
    expect(selection.shown).toEqual({ price: 5400, mrp: 6000 });
    expect(selection.discountPercent).toBe(10);
  });
});

describe("shop helpers", () => {
  it("labels and describes a shop", () => {
    expect(shopLabel(shop())).toBe("AVAILABLE");
    expect(shopLabel(shop({ isOpen: false }))).toBe("CLOSED");
    expect(shopLabel(shop({ deliverable: false, isOpen: true }))).toBe("TOO_FAR");
    expect(shopMeta(shop())).toBe("1.2 km · ₹15 delivery");
    expect(shopMeta(shop({ deliveryFee: 0, distanceKm: null }))).toBe("Free delivery");
  });

  it("builds the buy-now checkout link", () => {
    expect(buyNowHref("v1", "b2")).toBe("/checkout?variantId=v1&quantity=1&branchId=b2");
    expect(buyNowHref("v1")).toBe("/checkout?variantId=v1&quantity=1");
  });
});

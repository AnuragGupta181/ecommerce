import { formatDistance } from "./geo";
import { formatINR } from "./format";
import type { OfferLabel, ProductDetail, Shop, ShopOffer } from "./types";

type Variant = ProductDetail["variants"][number];

export const OFFER_LABEL: Record<OfferLabel, string> = { AVAILABLE: "Open", CLOSED: "Closed", OUT_OF_STOCK: "Out of stock", TOO_FAR: "Too far" };

/** Label for a shop on its own (no item): open, closed with its reason, or out of range. */
export function shopLabel(shop: Shop): OfferLabel {
  if (!shop.deliverable) return "TOO_FAR";
  return shop.isOpen ? "AVAILABLE" : "CLOSED";
}

/** "1.2 km · ₹15 delivery"; the fee is the server's figure for this location. */
export function shopMeta(shop: Shop): string {
  const fee = shop.deliveryFee === 0 ? "Free delivery" : `${formatINR(shop.deliveryFee)} delivery`;
  return [formatDistance(shop.distanceKm), fee].filter(Boolean).join(" · ");
}

export type Selection = {
  variant: Variant | undefined;
  offer: ShopOffer | undefined;
  /** What the price block shows: the chosen shop's offer, else the variant's own price. */
  shown: { price: number; mrp: number } | undefined;
  discountPercent: number;
  buyable: boolean;
  unavailableReason: string | null;
  lowStock: number | null;
};

/**
 * The app's product-screen rules (mobile app/product/[slug].tsx): the chosen variant or the first
 * in stock; the chosen shop if it can sell now, else the server's best available offer.
 */
export function selectOffer(product: Pick<ProductDetail, "variants">, variantId?: string, listingId?: string): Selection {
  const variant = product.variants.find((v) => v.id === variantId) ?? product.variants.find((v) => v.inStock) ?? product.variants[0];
  const offers = variant?.offers ?? [];
  const offer = offers.find((o) => o.listingId === listingId && o.label === "AVAILABLE") ?? offers.find((o) => o.label === "AVAILABLE") ?? offers[0];
  const shown = offer ?? variant;
  const buyable = offer ? offer.label === "AVAILABLE" : !!variant?.inStock;
  const discountPercent = offer ? offer.discountPercent : variant && variant.mrp > variant.price ? Math.round(((variant.mrp - variant.price) / variant.mrp) * 100) : 0;
  const stockLeft = offer ? offer.stockLeft : variant?.stock;
  const lowStock = buyable && stockLeft !== null && stockLeft !== undefined && stockLeft > 0 && stockLeft <= 5 ? stockLeft : null;
  const unavailableReason = buyable ? null : offer?.label === "CLOSED" ? "Shop closed right now" : offer?.label === "TOO_FAR" ? "No shop delivers here yet" : "Out of stock";
  return { variant, offer, shown: shown ? { price: shown.price, mrp: shown.mrp } : undefined, discountPercent, buyable, unavailableReason, lowStock };
}

/** Checkout link for "Buy now": the server re-prices it, this only carries the choice. */
export function buyNowHref(variantId: string, branchId?: string, quantity = 1): string {
  const params = new URLSearchParams({ variantId, quantity: String(quantity) });
  if (branchId) params.set("branchId", branchId);
  return `/checkout?${params.toString()}`;
}

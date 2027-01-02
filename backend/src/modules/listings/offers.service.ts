import type { Prisma } from "../../generated/prisma/client.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { approxRoadKm } from "../geo/geo.js";
import type { Point } from "../geo/geo.types.js";
import { shopHoursOf, shopStatus } from "../branches/shop-status.js";
import { quoteDelivery, termsOf } from "../pricing/delivery.js";
import type { OfferLabel } from "./listings.types.js";

const SCARCE = 5;

export const offerBranchSelect = {
  id: true,
  name: true,
  lat: true,
  lng: true,
  isActive: true,
  isOnline: true,
  offlineMessage: true,
  opensAt: true,
  closesAt: true,
  deliveryRadiusKm: true,
  deliveryRatePerKm: true,
  minDeliveryFee: true,
  freeDeliveryAbove: true,
  vendor: { select: { id: true, slug: true, shopName: true, status: true, logoUrl: true, onlineReturn: true, replaceAtShop: true, refundAtShop: true } },
} satisfies Prisma.BranchSelect;

export type OfferBranch = Prisma.BranchGetPayload<{ select: typeof offerBranchSelect }>;

/** A shop's status and delivery terms as seen from the customer's point (null = unknown). */
export function describeShop(branch: OfferBranch, point: Point | null, now = new Date()) {
  const status = shopStatus(shopHoursOf(branch), now);
  const distanceKm = point ? approxRoadKm(point, branch) : null;
  const delivery = quoteDelivery(termsOf(branch), distanceKm);
  return {
    branchId: branch.id,
    branchName: branch.name,
    vendorId: branch.vendor.id,
    vendorSlug: branch.vendor.slug,
    vendorName: branch.vendor.shopName,
    logoUrl: branch.vendor.logoUrl,
    isOpen: status.state === "OPEN",
    statusMessage: status.message,
    distanceKm,
    deliveryFee: delivery.fee,
    freeDeliveryAbove: delivery.freeAbove,
    deliverable: delivery.deliverable,
    /** Shown before the customer buys: return in the app, or what the shop does at its counter. */
    returns: { online: branch.vendor.onlineReturn, replaceAtShop: branch.vendor.replaceAtShop, refundAtShop: branch.vendor.refundAtShop },
  };
}

export type ShopView = ReturnType<typeof describeShop>;

type ListingWithBranch = {
  id: string;
  variantId: string;
  price: number;
  mrp: number;
  offerPrice: number | null;
  offerMrp: number | null;
  offerQty: number;
  stock: number;
  isAvailable: boolean;
  branch: OfferBranch;
};

export function toOffer(listing: ListingWithBranch, point: Point | null, now = new Date()) {
  const shop = describeShop(listing.branch, point, now);
  const inStock = listing.stock > 0;
  const label: OfferLabel = !inStock ? "OUT_OF_STOCK" : !shop.isOpen ? "CLOSED" : !shop.deliverable ? "TOO_FAR" : "AVAILABLE";
  // A batch offer is what the next unit sells for, so it is the price shown.
  const price = listing.offerPrice ?? listing.price;
  const mrp = listing.offerMrp ?? listing.mrp;
  return {
    listingId: listing.id,
    variantId: listing.variantId,
    price,
    mrp,
    discountPercent: mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0,
    /** Set when only some units sell at `price` (a clearance batch); the rest sell at `regularPrice`. */
    limitedOffer: listing.offerPrice !== null && listing.offerQty < listing.stock ? { quantity: listing.offerQty, regularPrice: listing.price, regularMrp: listing.mrp } : null,
    inStock,
    // Exact stock is shown to customers ("3 left") only when scarce.
    stockLeft: inStock && listing.stock <= SCARCE ? listing.stock : null,
    label,
    shop,
  };
}

export type Offer = ReturnType<typeof toOffer>;

const labelRank: Record<OfferLabel, number> = { AVAILABLE: 0, CLOSED: 1, OUT_OF_STOCK: 2, TOO_FAR: 3 };

/**
 * Shops that can take the order first, then the cheapest to the door (price plus delivery fee),
 * then the nearest. Every card, the product page and the cart's default shop use this order, so the
 * price a card shows is the one the customer gets.
 */
export function rankOffers(offers: Offer[]): Offer[] {
  return [...offers].sort(
    (a, b) =>
      labelRank[a.label] - labelRank[b.label] ||
      a.price + a.shop.deliveryFee - (b.price + b.shop.deliveryFee) ||
      (a.shop.distanceKm !== null && b.shop.distanceKm !== null ? a.shop.distanceKm - b.shop.distanceKm : 0),
  );
}

/** Listings customers may see: available pack listings of approved vendors' active shops. */
export const visibleListingWhere: Prisma.BranchVariantStockWhereInput = {
  isAvailable: true,
  // Loose goods (sold by weight) are counter-only; online sells packs.
  variant: { unit: "PIECE" },
  branch: { isActive: true, vendor: { status: "APPROVED" } },
};

export async function loadOffers(db: Db, variantIds: string[], point: Point | null, now = new Date()) {
  if (variantIds.length === 0) return new Map<string, Offer[]>();
  const listings = await db.branchVariantStock.findMany({
    where: { ...visibleListingWhere, variantId: { in: variantIds } },
    select: { id: true, variantId: true, price: true, mrp: true, offerPrice: true, offerMrp: true, offerQty: true, stock: true, isAvailable: true, branch: { select: offerBranchSelect } },
  });
  const byVariant = new Map<string, Offer[]>();
  for (const listing of listings) {
    const list = byVariant.get(listing.variantId) ?? [];
    list.push(toOffer(listing, point, now));
    byVariant.set(listing.variantId, list);
  }
  for (const [variantId, list] of byVariant) byVariant.set(variantId, rankOffers(list));
  return byVariant;
}

/** Every shop selling this variant, ranked; the first one is the default pick. */
export async function offersForVariant(variantId: string, point: Point | null) {
  return (await loadOffers(prisma, [variantId], point)).get(variantId) ?? [];
}

/** The listing the cart should use when the customer did not choose a shop. */
export async function defaultListing(db: Db, variantId: string, point: Point | null) {
  const offers = (await loadOffers(db, [variantId], point)).get(variantId) ?? [];
  return offers.find((offer) => offer.label === "AVAILABLE") ?? null;
}

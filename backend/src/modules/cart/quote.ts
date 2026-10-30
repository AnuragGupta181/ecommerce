import type { Coupon } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { Db } from "../../infra/db/prisma.js";
import { resolveCoupon, toPricingCoupon } from "../coupons/coupons.service.js";
import { deliveryDistanceKm } from "../geo/geo.js";
import type { Point } from "../geo/geo.types.js";
import { describeShop, offerBranchSelect, type OfferBranch, type ShopView } from "../listings/offers.service.js";
import { quoteDelivery, termsOf } from "../pricing/delivery.js";
import { calculatePricing, takeTiers } from "../pricing/pricing.js";
import type { PriceSummary } from "../pricing/pricing.types.js";
import { sellableTiers } from "../branch-stock/branch-stock.service.js";
import { getSettings } from "../settings/settings.service.js";
import type { QuoteOptions, RequestedLine } from "./cart.types.js";

export const MAX_QTY_PER_LINE = 10;

const variantSelect = {
  id: true,
  sku: true,
  label: true,
  isActive: true,
  unit: true,
  product: {
    select: {
      id: true,
      slug: true,
      name: true,
      isActive: true,
      brand: { select: { name: true } },
      images: { take: 1, orderBy: { sortOrder: "asc" as const }, select: { url: true } },
    },
  },
} as const;

export type QuoteLine = Awaited<ReturnType<typeof loadLines>>[number];

/**
 * Prices the requested lines from one shop's listings and flags anything that shop
 * can't sell right now. The prices are the shop's own, never the catalog reference price:
 * units sell first-expiry-first at their batch's price, so one line can span price tiers
 * ("2 × ₹80 + 3 × ₹100").
 */
export async function loadLines(db: Db, branchId: string, requested: RequestedLine[]) {
  const variantIds = requested.map((line) => line.variantId);
  const [variants, listings] = await Promise.all([
    db.productVariant.findMany({ where: { id: { in: variantIds } }, select: variantSelect }),
    db.branchVariantStock.findMany({
      where: { branchId, variantId: { in: variantIds } },
      select: { id: true, variantId: true, price: true, mrp: true, stock: true, isAvailable: true },
    }),
  ]);
  const variantById = new Map(variants.map((variant) => [variant.id, variant]));
  const listingByVariant = new Map(listings.map((listing) => [listing.variantId, listing]));
  const stockTiers = await sellableTiers(db, listings);

  return requested.flatMap((line) => {
    const variant = variantById.get(line.variantId);
    if (!variant) return [];
    const listing = listingByVariant.get(line.variantId);
    const sellable = listing ? (stockTiers.get(listing.id) ?? []) : [];
    // Batches past expiry stay in `stock` until the daily job retires them, but never sell.
    const stock = Math.min(listing?.stock ?? 0, sellable.reduce((sum, tier) => sum + tier.quantity, 0));
    const unavailableReason = !variant.isActive || !variant.product.isActive
      ? "No longer available"
      : variant.unit !== "PIECE"
        ? "Sold loose at the shop counter only"
        : !listing || !listing.isAvailable
        ? "Not sold at this shop"
        : stock <= 0
          ? "Out of stock"
          : stock < line.quantity
            ? `Only ${stock} left`
            : null;
    const tiers = (unavailableReason === null ? takeTiers(sellable, line.quantity) : null) ?? [];
    const head = tiers[0] ?? sellable[0];
    const price = head?.price ?? listing?.price ?? 0;
    const mrp = head?.mrp ?? listing?.mrp ?? 0;
    const lineTotal = tiers.length > 0 ? tiers.reduce((sum, tier) => sum + tier.price * tier.quantity, 0) : price * line.quantity;
    const lineMrp = tiers.length > 0 ? tiers.reduce((sum, tier) => sum + tier.mrp * tier.quantity, 0) : mrp * line.quantity;
    return [
      {
        id: line.cartItemId ?? variant.id,
        listingId: listing?.id ?? null,
        quantity: line.quantity,
        maxQuantity: Math.max(0, Math.min(stock, MAX_QTY_PER_LINE)),
        available: unavailableReason === null,
        unavailableReason,
        lineMrp,
        lineTotal,
        /** Bill lines when the units span batches at different prices; empty when unavailable. */
        tiers,
        variant: { id: variant.id, sku: variant.sku, label: variant.label, mrp, price },
        product: {
          id: variant.product.id,
          slug: variant.product.slug,
          name: variant.product.name,
          brand: variant.product.brand?.name ?? null,
          imageUrl: variant.product.images[0]?.url ?? null,
        },
      },
    ];
  });
}

export async function loadShop(db: Db, branchId: string): Promise<OfferBranch> {
  const branch = await db.branch.findUnique({ where: { id: branchId }, select: offerBranchSelect });
  if (!branch) throw AppError.notFound("Shop");
  return branch;
}

export type Quote = {
  lines: QuoteLine[];
  summary: PriceSummary;
  coupon: Coupon | null;
  shop: ShopView;
  distanceKm: number | null;
  deliverable: boolean;
};

/**
 * Prices the available lines for one shop and destination.
 * `strict` (checkout) turns any coupon problem into an error; otherwise it is reported in `summary.couponError`.
 */
export async function buildQuote(
  db: Db,
  userId: string,
  branch: OfferBranch,
  destination: Point | null,
  lines: QuoteLine[],
  { couponCode, useCoins = false, fulfilment = "DELIVERY" }: QuoteOptions,
  strict = false,
): Promise<Quote> {
  const [settings, user, distanceKm] = await Promise.all([
    getSettings(db),
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { coinBalance: true } }),
    destination ? deliveryDistanceKm(branch, destination) : Promise.resolve(null),
  ]);

  let coupon: Coupon | null = null;
  let resolveError: string | null = null;
  if (couponCode) {
    try {
      coupon = await resolveCoupon(db, couponCode, userId);
    } catch (error) {
      if (strict || !(error instanceof AppError)) throw error;
      resolveError = error.message;
    }
  }

  // A pickup needs no rider: no fee, and any distance is fine.
  const delivery = fulfilment === "PICKUP" ? { fee: 0, freeAbove: null, deliverable: true } : quoteDelivery(termsOf(branch), distanceKm);
  const summary = calculatePricing({
    lines: lines.filter((line) => line.available).flatMap((line) => line.tiers),
    coupon: coupon ? toPricingCoupon(coupon) : null,
    coinBalance: user.coinBalance,
    useCoins,
    settings,
    delivery: { fee: delivery.fee, freeAbove: delivery.freeAbove },
  });

  if (strict && summary.couponError) throw new AppError("COUPON_INVALID", summary.couponError);
  if (resolveError) summary.couponError = resolveError;

  const shop = describeShop(branch, destination);
  return {
    lines,
    summary,
    coupon: summary.couponCode ? coupon : null,
    shop: { ...shop, distanceKm, deliveryFee: delivery.fee, deliverable: delivery.deliverable },
    distanceKm,
    deliverable: delivery.deliverable,
  };
}

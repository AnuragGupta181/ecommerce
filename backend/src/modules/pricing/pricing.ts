import type { BatchPriceTerms, ListingPriceTerms, PriceSummary, PriceTier, PricingCoupon, PricingInput } from "./pricing.types.js";

/**
 * Pure price calculation shared by cart preview and order placement.
 * All amounts are integer paise; 1 coin = ₹1 = 100 paise.
 *
 * Order of operations: items → coupon → coins → delivery fee → payable.
 */

export const PAISE_PER_COIN = 100;

export function couponDiscountFor(coupon: PricingCoupon, itemsTotal: number): number {
  const raw = coupon.type === "PERCENT" ? Math.floor((itemsTotal * coupon.value) / 100) : coupon.value;
  const capped = coupon.maxDiscount !== null ? Math.min(raw, coupon.maxDiscount) : raw;
  return Math.max(0, Math.min(capped, itemsTotal));
}

export function calculatePricing({ lines, coupon, coinBalance, useCoins, settings, delivery }: PricingInput): PriceSummary {
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const itemsMrp = lines.reduce((sum, line) => sum + line.mrp * line.quantity, 0);
  const itemsTotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const mrpDiscount = itemsMrp - itemsTotal;

  let couponDiscount = 0;
  let couponError: string | null = null;
  if (coupon) {
    if (itemsTotal < coupon.minOrderValue) {
      const short = coupon.minOrderValue - itemsTotal;
      couponError = `Add items worth ₹${Math.ceil(short / 100)} more to use ${coupon.code}`;
    } else {
      couponDiscount = couponDiscountFor(coupon, itemsTotal);
    }
  }

  const afterCoupon = itemsTotal - couponDiscount;

  const coinCap = Math.floor((afterCoupon * settings.coinMaxRedeemPercent) / 100 / PAISE_PER_COIN);
  const coinsAvailable = Math.max(0, coinBalance);
  const coinsRedeemable = Math.max(0, Math.min(coinsAvailable, coinCap));
  const coinsUsed = useCoins ? coinsRedeemable : 0;
  const coinsDiscount = coinsUsed * PAISE_PER_COIN;

  const baseFee = delivery ? delivery.fee : settings.deliveryFee;
  const freeAbove = delivery ? delivery.freeAbove : settings.freeDeliveryThreshold;
  const qualifiesForFreeDelivery = freeAbove !== null && afterCoupon >= freeAbove;
  const deliveryFee = itemCount === 0 || qualifiesForFreeDelivery ? 0 : baseFee;
  const amountForFreeDelivery = itemCount === 0 || qualifiesForFreeDelivery || freeAbove === null ? 0 : freeAbove - afterCoupon;

  const goodsPayable = afterCoupon - coinsDiscount;
  const payable = goodsPayable + deliveryFee;
  // Coins are earned on the goods value actually paid, not on delivery charges.
  const coinsToEarn = Math.floor(goodsPayable / (100 * PAISE_PER_COIN)) * settings.coinEarnPer100;

  return {
    itemCount,
    itemsMrp,
    itemsTotal,
    mrpDiscount,
    couponCode: coupon && !couponError ? coupon.code : null,
    couponDiscount,
    couponError,
    coinsAvailable,
    coinsRedeemable,
    coinsUsed,
    coinsDiscount,
    deliveryFee,
    amountForFreeDelivery,
    payable,
    totalSavings: mrpDiscount + couponDiscount + coinsDiscount,
    coinsToEarn,
  };
}

/**
 * What one unit from a batch sells for, and the MRP printed on it. A batch offer overrides the
 * listing price and a batch MRP overrides the listing MRP. See docs/adr/0003-stock-batches.md.
 */
export function batchTerms(batch: BatchPriceTerms, listing: ListingPriceTerms): { price: number; mrp: number } {
  return { price: batch.salePrice ?? listing.price, mrp: batch.mrp ?? listing.mrp };
}

/** Selling above the printed MRP is illegal. */
export const withinMrp = (terms: { price: number; mrp: number }) => terms.price <= terms.mrp;

/** Units in sell order become bill lines: consecutive units at the same price and MRP share one. */
export function priceTiers(units: PriceTier[]): PriceTier[] {
  const tiers: PriceTier[] = [];
  for (const unit of units) {
    if (unit.quantity <= 0) continue;
    const last = tiers[tiers.length - 1];
    if (last && last.price === unit.price && last.mrp === unit.mrp) last.quantity += unit.quantity;
    else tiers.push({ ...unit });
  }
  return tiers;
}

/**
 * The price the next unit sells at when it is not the listing's own (a clearance batch, or a
 * batch with a different MRP), and how many units are at it. Null when the listing price applies.
 * `stock` is every sellable unit as tiers, in sell order.
 */
export function currentOffer(stock: PriceTier[], listing: ListingPriceTerms): PriceTier | null {
  const head = priceTiers(stock)[0];
  if (!head || (head.price === listing.price && head.mrp === listing.mrp)) return null;
  return head;
}

/** The first `quantity` units of a listing's sellable stock as bill tiers; null if the stock cannot cover it. */
export function takeTiers(stock: PriceTier[], quantity: number): PriceTier[] | null {
  const units: PriceTier[] = [];
  let remaining = quantity;
  for (const tier of stock) {
    if (remaining === 0) break;
    const take = Math.min(tier.quantity, remaining);
    units.push({ ...tier, quantity: take });
    remaining -= take;
  }
  return remaining === 0 ? priceTiers(units) : null;
}

/** Groups the units a sale took, in sell order, into bill lines by price and MRP, keeping which batches each line came from. */
export function billLines<T extends { quantity: number; unitPrice: number; unitMrp: number }>(splits: T[]): (PriceTier & { splits: T[] })[] {
  const lines: (PriceTier & { splits: T[] })[] = [];
  for (const split of splits) {
    const last = lines[lines.length - 1];
    if (last && last.price === split.unitPrice && last.mrp === split.unitMrp) {
      last.quantity += split.quantity;
      last.splits.push(split);
    } else {
      lines.push({ quantity: split.quantity, price: split.unitPrice, mrp: split.unitMrp, splits: [split] });
    }
  }
  return lines;
}

/** How many stock units make the unit a price is quoted in: 1 piece, or 1000 g per kg. */
export const UNIT_BASE = { PIECE: 1, WEIGHT: 1000 } as const;
export type SellUnitName = keyof typeof UNIT_BASE;

/** Money for `quantity` stock units at `unitPrice` (per piece, or per kg for loose goods), in paise. */
export function amountFor(unitPrice: number, quantity: number, unit: SellUnitName = "PIECE"): number {
  return Math.round((unitPrice * quantity) / UNIT_BASE[unit]);
}

export type GstSplit = { taxable: number; tax: number; cgst: number; sgst: number };

/**
 * Splits a GST-inclusive amount into taxable value and tax at `rateBps` (500 = 5%). Sales inside
 * the shop's own state carry CGST and SGST in equal halves; an odd paisa goes to SGST.
 */
export function gstSplit(inclusive: number, rateBps: number): GstSplit {
  const taxable = Math.round((inclusive * 10_000) / (10_000 + rateBps));
  const tax = inclusive - taxable;
  const cgst = Math.floor(tax / 2);
  return { taxable, tax, cgst, sgst: tax - cgst };
}

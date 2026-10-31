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

// ───────────────────────── counter bills ─────────────────────────

/** FLAT is paise; PERCENT is basis points (1000 = 10%). */
export type Discount = { type: "FLAT" | "PERCENT"; value: number };

export function discountAmount(discount: Discount | undefined, base: number): number {
  if (!discount || base <= 0) return 0;
  const raw = discount.type === "FLAT" ? discount.value : Math.floor((base * discount.value) / 10_000);
  return Math.max(0, Math.min(raw, base));
}

/** Splits `amount` over `weights` in proportion, largest remainder first, so the parts sum exactly. */
export function allocate(amount: number, weights: number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (amount <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (amount * weight) / total);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((sum, part) => sum + part, 0);
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left === 0) break;
    parts[index]! += 1;
    left -= 1;
  }
  return parts;
}

export type CounterLine = {
  key: string;
  unit: SellUnitName;
  /** Pieces, or grams for loose goods. */
  quantity: number;
  /** Sellable stock in sell order (FEFO) as tiers. */
  stock: PriceTier[];
  gstRateBps: number;
  /** Cashier's price per piece (or per kg) for the whole line; never above MRP. */
  priceOverride?: number;
  discount?: Discount;
};

export type CounterExtra = { key: string; price: number; quantity: number; gstRateBps: number };

export type PricedCounterLine = {
  key: string;
  /** Units by price in sell order; empty when the line has an error. */
  parts: PriceTier[];
  gross: number;
  mrpTotal: number;
  lineDiscount: number;
  /** Share of the bill discount. */
  billDiscount: number;
  total: number;
  taxable: number;
  cgst: number;
  sgst: number;
  error: string | null;
};

export type PricedCounterExtra = { key: string; total: number; taxable: number; cgst: number; sgst: number };

export type CounterBill = {
  lines: PricedCounterLine[];
  extras: PricedCounterExtra[];
  itemsGross: number;
  itemsMrp: number;
  lineDiscount: number;
  billDiscount: number;
  extrasTotal: number;
  taxable: number;
  cgst: number;
  sgst: number;
  roundOff: number;
  total: number;
  savings: number;
  /** True when any line could not be priced; such a bill cannot be saved. */
  hasErrors: boolean;
};

const taxOf = (amount: number, rateBps: number, showGst: boolean) =>
  showGst ? gstSplit(amount, rateBps) : { taxable: amount, tax: 0, cgst: 0, sgst: 0 };

/**
 * Prices a counter bill. Order: units take FEFO price tiers (or the cashier's override), line
 * discounts, then the bill discount shared over lines by value, then GST on what is left (only
 * shown for REGULAR shops), extras, and a round off to the whole rupee.
 */
export function priceCounterBill({ lines, extras = [], billDiscount, showGst }: { lines: CounterLine[]; extras?: CounterExtra[]; billDiscount?: Discount; showGst: boolean }): CounterBill {
  const priced = lines.map((line) => {
    const taken = takeTiers(line.stock, line.quantity);
    if (!taken) {
      const left = line.stock.reduce((sum, tier) => sum + tier.quantity, 0);
      return { line, parts: [] as PriceTier[], gross: 0, mrpTotal: 0, lineDiscount: 0, error: `Only ${left}${line.unit === "WEIGHT" ? " g" : ""} left` };
    }
    const lowestMrp = Math.min(...taken.map((tier) => tier.mrp));
    if (line.priceOverride !== undefined && line.priceOverride > lowestMrp) {
      return { line, parts: [] as PriceTier[], gross: 0, mrpTotal: 0, lineDiscount: 0, error: "Price cannot be above MRP" };
    }
    const parts = line.priceOverride === undefined ? taken : priceTiers(taken.map((tier) => ({ ...tier, price: line.priceOverride! })));
    // One price for the whole line is one amount, so an offline counter computes the same paise.
    const gross = line.priceOverride === undefined ? parts.reduce((sum, part) => sum + amountFor(part.price, part.quantity, line.unit), 0) : amountFor(line.priceOverride, line.quantity, line.unit);
    const mrpTotal = parts.reduce((sum, part) => sum + amountFor(part.mrp, part.quantity, line.unit), 0);
    return { line, parts, gross, mrpTotal, lineDiscount: discountAmount(line.discount, gross), error: null as string | null };
  });

  const afterLine = priced.map((row) => (row.error ? 0 : row.gross - row.lineDiscount));
  const billCut = discountAmount(billDiscount, afterLine.reduce((sum, value) => sum + value, 0));
  const shares = allocate(billCut, afterLine);

  const pricedLines: PricedCounterLine[] = priced.map((row, index) => {
    const total = afterLine[index]! - shares[index]!;
    const tax = taxOf(total, row.line.gstRateBps, showGst);
    return {
      key: row.line.key,
      parts: row.parts,
      gross: row.gross,
      mrpTotal: row.mrpTotal,
      lineDiscount: row.error ? 0 : row.lineDiscount,
      billDiscount: shares[index]!,
      total,
      taxable: tax.taxable,
      cgst: tax.cgst,
      sgst: tax.sgst,
      error: row.error,
    };
  });
  const pricedExtras: PricedCounterExtra[] = extras.map((extra) => {
    const total = extra.price * extra.quantity;
    const tax = taxOf(total, extra.gstRateBps, showGst);
    return { key: extra.key, total, taxable: tax.taxable, cgst: tax.cgst, sgst: tax.sgst };
  });

  const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((acc, row) => acc + pick(row), 0);
  const ok = pricedLines.filter((line) => !line.error);
  const beforeRound = sum(ok, (line) => line.total) + sum(pricedExtras, (extra) => extra.total);
  const total = Math.round(beforeRound / 100) * 100;
  const itemsMrp = sum(ok, (line) => line.mrpTotal);
  return {
    lines: pricedLines,
    extras: pricedExtras,
    itemsGross: sum(ok, (line) => line.gross),
    itemsMrp,
    lineDiscount: sum(ok, (line) => line.lineDiscount),
    billDiscount: billCut,
    extrasTotal: sum(pricedExtras, (extra) => extra.total),
    taxable: sum(ok, (line) => line.taxable) + sum(pricedExtras, (extra) => extra.taxable),
    cgst: sum(ok, (line) => line.cgst) + sum(pricedExtras, (extra) => extra.cgst),
    sgst: sum(ok, (line) => line.sgst) + sum(pricedExtras, (extra) => extra.sgst),
    roundOff: total - beforeRound,
    total,
    savings: Math.max(0, itemsMrp - sum(ok, (line) => line.total)),
    hasErrors: pricedLines.some((line) => line.error !== null),
  };
}

export type PaymentPart = { mode: "CASH" | "UPI" | "COINS" | "OTHER" | "MEMBERSHIP"; amount: number };

/**
 * Checks a split payment against the bill: the parts must add up to the total exactly, and cash
 * handed over must cover the cash part. Returns the change to give back.
 */
export function settlePayments(total: number, payments: PaymentPart[], cashTendered?: number): { changeDue: number | null; primary: PaymentPart["mode"] } | { error: string } {
  if (payments.some((part) => part.amount <= 0)) return { error: "Every payment must be more than zero" };
  const paid = payments.reduce((sum, part) => sum + part.amount, 0);
  if (paid !== total) return { error: `Payments add up to ₹${paid / 100}, the bill is ₹${total / 100}` };
  const cash = payments.filter((part) => part.mode === "CASH").reduce((sum, part) => sum + part.amount, 0);
  if (cashTendered !== undefined && cashTendered < cash) return { error: "Cash received is less than the cash part" };
  const primary = [...payments].sort((a, b) => b.amount - a.amount)[0]?.mode ?? "CASH";
  return { changeDue: cashTendered === undefined ? null : cashTendered - cash, primary };
}

/** Sellable stock left after the first `quantity` units are taken, so a second bag line for the same item sees what remains. */
export function withoutFirst(stock: PriceTier[], quantity: number): PriceTier[] {
  const left: PriceTier[] = [];
  let skip = quantity;
  for (const tier of stock) {
    const taken = Math.min(tier.quantity, skip);
    skip -= taken;
    if (tier.quantity > taken) left.push({ ...tier, quantity: tier.quantity - taken });
  }
  return left;
}

// ───────────────────────── coins at the counter ─────────────────────────

/** Coins a counter bill may take: the shop-wide percent cap, the per-bill cap, and the balance. */
export function counterCoinsRedeemable({ total, balance, maxPercent, maxPerBill }: { total: number; balance: number; maxPercent: number; maxPerBill: number }): number {
  return Math.max(0, Math.min(balance, Math.floor((total * maxPercent) / 100 / PAISE_PER_COIN), maxPerBill));
}

/**
 * Coins a counter bill earns, on what was paid in money (not coins), as online orders earn them,
 * capped per phone per shop per day so a counter cannot farm coins.
 */
export function counterCoinsEarned({ paidInMoney, earnPer100, earnedToday, dailyCap }: { paidInMoney: number; earnPer100: number; earnedToday: number; dailyCap: number }): number {
  const earned = Math.floor(paidInMoney / (100 * PAISE_PER_COIN)) * earnPer100;
  return Math.max(0, Math.min(earned, dailyCap - earnedToday));
}

// ───────────────────────── shop memberships ─────────────────────────

/** Most of a bill the membership bonus may pay, so a bonus is spread over many visits (ADR 0006). */
export const MEMBERSHIP_BONUS_MAX_BPS = 1_000;

export type MembershipBalance = { deposit: number; bonus: number };

/** What a membership can pay on a bill of `total`: bonus up to its share of the bill, then deposit. */
export function membershipAvailable(total: number, balance: MembershipBalance) {
  const bonus = Math.min(balance.bonus, Math.floor((total * MEMBERSHIP_BONUS_MAX_BPS) / 10_000));
  return { bonus, deposit: Math.min(balance.deposit, total - bonus), max: Math.min(total, bonus + balance.deposit) };
}

/**
 * Splits `amount` paid from a membership into bonus and deposit. Bonus goes first because it
 * expires; the deposit is the customer's own money and keeps.
 */
export function membershipSplit(amount: number, total: number, balance: MembershipBalance): { bonus: number; deposit: number } | { error: string } {
  const available = membershipAvailable(total, balance);
  if (amount <= 0) return { error: "Enter an amount to pay from the membership" };
  if (amount > available.max) return { error: `The membership can pay at most ₹${available.max / 100} of this bill` };
  const bonus = Math.min(amount, available.bonus);
  return { bonus, deposit: amount - bonus };
}

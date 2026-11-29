import { formatINR } from "./format";
import type { PriceTier, ShopOffer } from "./types";

/** "2 × ₹80 + 3 × ₹100" when a line spans batches at different prices; null for a single price. */
export function tierBreakdown(tiers: PriceTier[] | undefined): string | null {
  if (!tiers || tiers.length < 2) return null;
  return tiers.map((tier) => `${tier.quantity} × ${formatINR(tier.price)}`).join(" + ");
}

/** "Only 2 at this price, then ₹100" for a clearance batch that covers part of the stock. */
export function limitedOfferNote(offer: Pick<ShopOffer, "limitedOffer"> | null | undefined): string | null {
  const limited = offer?.limitedOffer;
  if (!limited) return null;
  return `Only ${limited.quantity} at this price, then ${formatINR(limited.regularPrice)}`;
}

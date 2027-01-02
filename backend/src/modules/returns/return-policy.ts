import type { ReturnPolicy, ReturnReason, ReturnWish } from "../../generated/prisma/enums.js";

/** Pure return rules (ADR 0016): which rule an item is sold with, until when, and what it allows. */

export type Rule = { policy: ReturnPolicy; hours: number };
/** One level of the admin's rules; a missing part is taken from the next level. */
export type AdminLevel = { returnPolicy: ReturnPolicy | null; returnHours: number | null };
export type ShopRule = { policy: ReturnPolicy; hours: number | null };

export const HOUR_MS = 60 * 60 * 1000;
/** After asking, the customer has this long to come to the shop. */
export const COME_BY_MS = 48 * HOUR_MS;

/**
 * `shop` runs from the sub-category's rule to the parent's, `admin` from the product to the parent
 * category. The first rule found wins, the shop's before the admin's. A shop may give more time
 * than the admin, never less, also when the admin raises the limit later.
 */
export function resolveRule(shop: (ShopRule | undefined)[], admin: (AdminLevel | null | undefined)[], store: Rule): Rule {
  const adminPolicy = admin.find((level) => level?.returnPolicy)?.returnPolicy ?? store.policy;
  const adminHours = admin.find((level) => level != null && level.returnHours !== null)?.returnHours ?? store.hours;
  const own = shop.find((rule) => rule !== undefined);
  return { policy: own?.policy ?? adminPolicy, hours: Math.max(adminHours, own?.hours ?? 0) };
}

export function askUntil(deliveredAt: Date, hours: number): Date {
  return new Date(deliveredAt.getTime() + hours * HOUR_MS);
}

/** Why this request is not allowed by the item's policy, or null. Faulty goods always are. */
export function refusal(policy: ReturnPolicy, reason: ReturnReason, wish: ReturnWish): string | null {
  if (reason !== "CHANGED_MIND" || policy === "REFUND") return null;
  if (policy === "NONE") return "can be returned only if damaged, expired or wrong";
  return wish === "REPLACEMENT" ? null : "can be exchanged, not refunded";
}

/**
 * The expiry date (YYYY-MM-DD) that proves an item had not expired on its delivery day, or null when the
 * shop's records cannot prove it: a batch without a date, or one already past it.
 */
export function provenFreshUntil(expiryDates: (string | null)[], deliveryDay: string): string | null {
  if (expiryDates.length === 0) return null;
  let earliest: string | null = null;
  for (const date of expiryDates) {
    if (date === null || date < deliveryDay) return null;
    if (earliest === null || date < earliest) earliest = date;
  }
  return earliest;
}

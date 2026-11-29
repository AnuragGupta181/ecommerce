import { ApiError } from "./api-error";
import type { Shop } from "./types";

export type ShopConflict = { cartShop: Shop | null; newShop: Shop | null };

/** A cart holds one shop's items; adding from another returns 409 CART_SHOP_CONFLICT with both shops. */
export function shopConflict(error: unknown): ShopConflict | null {
  if (!(error instanceof ApiError) || error.code !== "CART_SHOP_CONFLICT") return null;
  const details = (error.details ?? {}) as Partial<ShopConflict>;
  return { cartShop: details.cartShop ?? null, newShop: details.newShop ?? null };
}

export function conflictMessage(conflict: ShopConflict): string {
  const current = conflict.cartShop?.vendorName ?? "another shop";
  const next = conflict.newShop?.vendorName ?? "this shop";
  return `Your cart has items from ${current}. Start a new cart from ${next}? Your current cart will be cleared.`;
}

/**
 * The server total moved after the shopper saw it (stock moved to another batch, an offer
 * ended, a fee changed): 409 PRICE_CHANGED with the new payable. Nothing was placed.
 */
export function priceChange(error: unknown): { payable: number | null } | null {
  if (!(error instanceof ApiError) || error.code !== "PRICE_CHANGED") return null;
  const payable = (error.details as { payable?: unknown } | undefined)?.payable;
  return { payable: typeof payable === "number" ? payable : null };
}

/** Checkout refuses a closed or too-far shop with 409 SHOP_UNAVAILABLE. */
export function isShopUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.code === "SHOP_UNAVAILABLE";
}

/** 409 PREPAID_ONLY: this customer must pay the shop by UPI first. */
export function isPrepaidOnly(error: unknown): boolean {
  return error instanceof ApiError && error.code === "PREPAID_ONLY";
}

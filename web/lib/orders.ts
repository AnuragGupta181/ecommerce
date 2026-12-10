import { formatINR } from "./format";
import type { OrderDetail, OrderStatus } from "./types";

/** Same words as the app (mobile components/orders/status-badge.tsx). */
export const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Placed",
  CONFIRMED: "Confirmed",
  PACKED: "Packed",
  RIDER_ASSIGNED: "Rider assigned",
  OUT_FOR_DELIVERY: "Out for delivery",
  READY_FOR_PICKUP: "Ready for pickup",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURN_REQUESTED: "Return requested",
  RETURNED: "Returned",
  RETURN_REJECTED: "Return rejected",
};

export type StatusTone = "good" | "bad" | "moving";

export function statusTone(status: OrderStatus): StatusTone {
  if (status === "DELIVERED" || status === "RETURNED") return "good";
  if (status === "CANCELLED" || status === "RETURN_REJECTED") return "bad";
  return "moving";
}

export const ORDER_FILTERS = [
  { value: undefined, label: "All" },
  { value: "active", label: "Active" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "returns", label: "Returns" },
] as const;

export type OrderFilter = (typeof ORDER_FILTERS)[number]["value"];

export function parseOrderFilter(value: string | null | undefined): OrderFilter {
  return ORDER_FILTERS.find((filter) => filter.value === value)?.value;
}

const DELIVERY_CANCEL_REASONS = ["Ordered by mistake", "Found a better price", "Delivery is taking too long", "Want to change items or address"];
const PICKUP_CANCEL_REASONS = ["Ordered by mistake", "Found a better price", "Can't come to the shop", "Want to change items"];

/** Delivery complaints make no sense for an order the customer collects. */
export function cancelReasons(fulfilment: "DELIVERY" | "PICKUP"): string[] {
  return fulfilment === "PICKUP" ? PICKUP_CANCEL_REASONS : DELIVERY_CANCEL_REASONS;
}
export const RETURN_REASONS = ["Item damaged or defective", "Wrong item delivered", "Item not as described", "Size or fit issue"];

/** The reason to send: a preset, or the shopper's own words for "Other" (the API wants at least 3 characters). */
export function chosenReason(choice: string | undefined, other: string): string | null {
  const reason = choice === "Other" ? other.trim() : choice;
  return reason && reason.length >= 3 ? reason : null;
}

export type BillRow = { label: string; value: string; saving?: boolean };

/** The order's bill, from the server's stored figures (never recomputed). */
export function billRows(order: Pick<OrderDetail, "itemsMrp" | "itemsTotal" | "couponCode" | "couponDiscount" | "coinsUsed" | "fulfilment" | "deliveryFee">): BillRow[] {
  const rows: BillRow[] = [
    { label: "Items total (MRP)", value: formatINR(order.itemsMrp) },
    { label: "Discount", value: `− ${formatINR(order.itemsMrp - order.itemsTotal)}`, saving: true },
  ];
  if (order.couponDiscount) rows.push({ label: `Coupon ${order.couponCode ?? ""}`.trim(), value: `− ${formatINR(order.couponDiscount)}`, saving: true });
  if (order.coinsUsed) rows.push({ label: "GroLo coins", value: `− ${order.coinsUsed} coins`, saving: true });
  rows.push({ label: order.fulfilment === "PICKUP" ? "Pickup" : "Delivery", value: order.deliveryFee ? formatINR(order.deliveryFee) : "FREE" });
  return rows;
}

/** Digits only, for wa.me links; null when there is nothing to dial. */
export function whatsappLink(number: string | null | undefined): string | null {
  const digits = number?.replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}` : null;
}

/**
 * What the shopper still owes the shop. A membership payment leaves `payable` alone and is
 * recorded as `membershipUsed` (orders.service: toPay = payable - membershipUsed), so UPI links
 * and "pay at the shop" copy must ask only for the rest.
 */
export function amountDue(order: Pick<OrderDetail, "payable" | "membershipUsed">): number {
  return Math.max(0, order.payable - (order.membershipUsed ?? 0));
}

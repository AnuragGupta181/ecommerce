import type { Fulfilment, OrderStatus } from "../../generated/prisma/enums.js";

/** The single source of truth for which status changes are allowed. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  // PLACED follows only from money received: placePaidOrder in order-transitions.ts.
  AWAITING_PAYMENT: ["CANCELLED"],
  PLACED: ["CONFIRMED", "RIDER_ASSIGNED", "READY_FOR_PICKUP", "CANCELLED"],
  CONFIRMED: ["PACKED", "RIDER_ASSIGNED", "READY_FOR_PICKUP", "CANCELLED"],
  PACKED: ["RIDER_ASSIGNED", "READY_FOR_PICKUP", "CANCELLED"],
  RIDER_ASSIGNED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "CANCELLED"],
  // Picked up at the counter; or, not collected, handed to a rider instead.
  READY_FOR_PICKUP: ["DELIVERED", "RIDER_ASSIGNED", "CANCELLED"],
  // Straight to RETURNED, and out of RETURN_REJECTED, only by the admin's refund (refundOnlineOrder).
  DELIVERED: ["RETURN_REQUESTED", "RETURNED"],
  RETURN_REQUESTED: ["RETURNED", "RETURN_REJECTED"],
  CANCELLED: [],
  RETURNED: [],
  RETURN_REJECTED: ["RETURNED"],
};

export const ACTIVE_STATUSES: readonly OrderStatus[] = [
  "PLACED",
  "CONFIRMED",
  "PACKED",
  "RIDER_ASSIGNED",
  "OUT_FOR_DELIVERY",
  "READY_FOR_PICKUP",
];

/** Steps that belong to one way of fulfilling an order. */
const DELIVERY_ONLY: readonly OrderStatus[] = ["RIDER_ASSIGNED", "OUT_FOR_DELIVERY"];
const PICKUP_ONLY: readonly OrderStatus[] = ["READY_FOR_PICKUP"];

/**
 * The transition table, narrowed to the order's fulfilment: delivery orders never wait for
 * pickup, and pickup orders reach a rider only once they are converted to delivery.
 */
export function canTransitionFor(fulfilment: Fulfilment, from: OrderStatus, to: OrderStatus): boolean {
  if (!canTransition(from, to)) return false;
  if (fulfilment === "DELIVERY") return !PICKUP_ONLY.includes(to);
  return !DELIVERY_ONLY.includes(to);
}

/** Statuses in which a rider can be (re)assigned. */
export const RIDER_ASSIGNABLE: readonly OrderStatus[] = ["PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP", "RIDER_ASSIGNED", "OUT_FOR_DELIVERY"];

/** How long an online order holds its stock while the customer pays. */
export const ONLINE_PAYMENT_MINUTES = 15;

const CUSTOMER_CANCELLABLE: readonly OrderStatus[] = ["AWAITING_PAYMENT", "PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP"];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export function canCustomerCancel(status: OrderStatus): boolean {
  return CUSTOMER_CANCELLABLE.includes(status);
}

export function canRequestReturn(
  status: OrderStatus,
  deliveredAt: Date | null,
  returnWindowDays: number,
  now = new Date(),
): boolean {
  if (status !== "DELIVERED" || !deliveredAt || returnWindowDays <= 0) return false;
  const deadline = deliveredAt.getTime() + returnWindowDays * 24 * 60 * 60 * 1000;
  return now.getTime() <= deadline;
}

/** Customer-facing step tracker shown in the app's order timeline. */
export const TIMELINE_STEPS: readonly OrderStatus[] = ["PLACED", "CONFIRMED", "PACKED", "RIDER_ASSIGNED", "OUT_FOR_DELIVERY", "DELIVERED"];
export const PICKUP_TIMELINE_STEPS: readonly OrderStatus[] = ["PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP", "DELIVERED"];

export type PickupPolicy = { unpaidReminderMins: number; unpaidCancelMins: number; paidReminderHours: number; paidHoldHours: number };
export type PickupState = { paid: boolean; placedAt: Date; readyAt: Date | null; remindedAt: Date | null; overdueAt: Date | null };

/**
 * What the pickup sweep should do now for one waiting pickup order. Unpaid orders run from when
 * they were placed (they hold stock); paid orders from when they were ready.
 */
export function pickupAction(order: PickupState, policy: PickupPolicy, now = new Date()): "CANCEL" | "REMIND" | "OVERDUE" | null {
  const minutesSince = (from: Date) => (now.getTime() - from.getTime()) / 60_000;
  if (!order.paid) {
    if (minutesSince(order.placedAt) >= policy.unpaidCancelMins) return "CANCEL";
    if (!order.remindedAt && minutesSince(order.placedAt) >= policy.unpaidReminderMins) return "REMIND";
    return null;
  }
  if (!order.readyAt) return null;
  if (!order.overdueAt && minutesSince(order.readyAt) >= policy.paidHoldHours * 60) return "OVERDUE";
  if (!order.remindedAt && minutesSince(order.readyAt) >= policy.paidReminderHours * 60) return "REMIND";
  return null;
}

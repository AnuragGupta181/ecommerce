import { formatINR } from "./format";
import type { DeliveryStatus, InstalmentStatus, PaymentPlan, Period, PlanPrice, SubscriptionStatus, SubscriptionSummary } from "./types";
import { formatDay } from "./weekdays";

/** Same choices and words as the app's plan screen (mobile app/plans/[id].tsx). */
export const PAYMENT_PLANS: { value: PaymentPlan; label: string; description: string }[] = [
  { value: "END_OF_PERIOD", label: "Pay at the end", description: "Pay the shop for what was delivered when the period ends" },
  { value: "UPFRONT", label: "Pay upfront", description: "Pay for the whole period at the start" },
  { value: "TWO_INSTALMENTS", label: "Two instalments", description: "Half at the start, the rest midway" },
];

export const PERIOD_LABEL: Record<Period, string> = { WEEKLY: "Weekly", MONTHLY: "Monthly" };

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = { ACTIVE: "Active", CANCELLED: "Cancelled", COMPLETED: "Completed" };

export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = { SCHEDULED: "Coming", DELIVERED: "Delivered", SKIPPED: "Skipped", MISSED: "Missed", CANCELLED: "Cancelled" };

const INSTALMENT_LABEL: Record<InstalmentStatus, string> = { PAID: "paid", PARTLY_PAID: "partly paid", DUE: "due", OVERDUE: "overdue", UPCOMING: "upcoming" };

export function instalmentLabel(status: InstalmentStatus): string {
  return INSTALMENT_LABEL[status];
}

/** "Weekly · ₹54/day · free delivery", the server's price for one period option. */
export function planPriceLabel(price: PlanPrice): string {
  return `${PERIOD_LABEL[price.period]} · ${formatINR(price.pricePerDelivery)}/day${price.deliveryFee ? "" : " · free delivery"}`;
}

const indiaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * Today in India as YYYY-MM-DD. The backend checks start dates against IST (pricing/subscription.ts
 * `todayIST`), and the web server may run in UTC, so the device or server timezone is not used.
 */
export function todayInIndia(now: Date): string {
  return indiaDate.format(now);
}

/** The list card's one-line status, worded like the app. */
export function subscriptionLine(item: Pick<SubscriptionSummary, "status" | "nextDelivery" | "slot">): string {
  if (item.status !== "ACTIVE") return SUBSCRIPTION_STATUS_LABEL[item.status];
  if (!item.nextDelivery) return "No more deliveries";
  return `Next: ${formatDay(item.nextDelivery)}${item.slot ? `, ${item.slot}` : ""}`;
}

/** Instalment rows only add information when there is more than one, or the shopper pays before the end. */
export function showInstalments(count: number, paymentPlan: PaymentPlan): boolean {
  return count > 1 || paymentPlan !== "END_OF_PERIOD";
}

/** End dates a pause may use: on or after its start, from the days the server says can still change. */
export function pauseEndOptions(changeable: string[], from: string | undefined): string[] {
  return from ? changeable.filter((date) => date >= from) : changeable;
}

/** Every date of a quoted schedule, scheduled and skipped together, in order. */
export function scheduleDates(schedule: { dates: string[]; skipped: string[] }): string[] {
  return [...new Set([...schedule.dates, ...schedule.skipped])].sort();
}

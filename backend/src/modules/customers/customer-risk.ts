import type { CancelCause, PaymentMethod } from "../../generated/prisma/enums.js";

/**
 * Pay-later risk from a customer's own cancels. Pure; the thresholds are fixed by the owner's
 * choice, not settings. See docs/adr/0006-customer-trust-and-membership.md.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const RISK_RULES = {
  /** Cancels older than this no longer count. */
  windowDays: 30,
  /** A change of mind this soon after placing is not held against anyone. */
  graceMinutes: 5,
  watchAt: 2,
  codOffAt: 3,
  /** Pay-later comes back once this many days pass with no new strike. */
  cleanDays: 60,
} as const;

/** Methods where the shop hands over goods before it has the money. */
export const PAY_LATER_METHODS: readonly PaymentMethod[] = ["COD", "UPI_ON_DELIVERY", "PAY_AT_SHOP"];

export type CancelEvent = { cause: CancelCause | null; placedAt: Date; cancelledAt: Date };
export type RiskLevel = "NONE" | "WATCH" | "COD_OFF";
export type CodRisk = { strikes: number; refusals: number; level: RiskLevel; blockUntil: Date | null };

function isStrike(event: CancelEvent): boolean {
  if (event.cause === "REFUSED" || event.cause === "NOT_COLLECTED") return true;
  if (event.cause !== "CUSTOMER") return false;
  return event.cancelledAt.getTime() - event.placedAt.getTime() >= RISK_RULES.graceMinutes * 60_000;
}

/** Strikes in the window; one refusal at the door is enough to turn pay-later off. */
export function codRisk(events: readonly CancelEvent[], now = new Date()): CodRisk {
  const since = now.getTime() - RISK_RULES.windowDays * DAY_MS;
  const strikes = events.filter((event) => event.cancelledAt.getTime() > since && isStrike(event));
  const refusals = strikes.filter((event) => event.cause === "REFUSED").length;
  const off = refusals >= 1 || strikes.length >= RISK_RULES.codOffAt;
  const last = Math.max(0, ...strikes.map((event) => event.cancelledAt.getTime()));
  return {
    strikes: strikes.length,
    refusals,
    level: off ? "COD_OFF" : strikes.length >= RISK_RULES.watchAt ? "WATCH" : "NONE",
    blockUntil: off ? new Date(last + RISK_RULES.cleanDays * DAY_MS) : null,
  };
}

export type PayLaterBlock = { reason: "DEFAULTER" | "SHOP" | "CANCELS"; until: Date | null };

/** Why pay-later is off for this customer at this shop, or null when it is allowed. */
export function payLaterBlock(state: { isDefaulter: boolean; codBlockedUntil: Date | null; shopBlocked: boolean }, now = new Date()): PayLaterBlock | null {
  if (state.isDefaulter) return { reason: "DEFAULTER", until: null };
  if (state.shopBlocked) return { reason: "SHOP", until: null };
  if (state.codBlockedUntil && state.codBlockedUntil.getTime() > now.getTime()) return { reason: "CANCELS", until: state.codBlockedUntil };
  return null;
}

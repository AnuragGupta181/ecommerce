import type { CustomerActivity } from "../../generated/prisma/enums.js";

/**
 * Customer tags from purchase history. Pure; the rules are fixed by the owner's choice, not
 * settings. See docs/adr/0006-customer-trust-and-membership.md.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 330 * 60_000;

export const TAG_RULES = {
  /** First purchase this recent: New. */
  newDays: 30,
  /** Days with a purchase in the last 30: Daily at 20, Active at 4. */
  dailyDays: 20,
  activeDays: 4,
  /** Was Active or Daily, then half the days or this long away: Slipping. */
  slippingGapDays: 15,
  /** No purchase for this long: Lost. */
  lostDays: 60,
  vipWindowDays: 90,
  vipShare: 0.1,
} as const;

export type Purchase = { at: Date; amount: number };
export type VisitStats = { firstAt: Date; lastAt: Date; days30: number; daysPrev30: number; spend90: number; visits90: number };

/** Shops count days in IST, so two bills on one shop day are one visit. */
const istDay = (at: Date) => new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

/**
 * Visit counts from the purchases of the last 90 days. `firstAt` and `lastAt` are the first and
 * last purchase ever, which can be older than the purchases passed in.
 */
export function visitStats(recent: readonly Purchase[], range: { firstAt: Date; lastAt: Date }, now = new Date()): VisitStats {
  const ago = (days: number) => now.getTime() - days * DAY_MS;
  const daysIn = (from: number, to: number) => new Set(recent.filter((p) => p.at.getTime() > from && p.at.getTime() <= to).map((p) => istDay(p.at))).size;
  const window = recent.filter((p) => p.at.getTime() > ago(TAG_RULES.vipWindowDays));
  return {
    firstAt: range.firstAt,
    lastAt: range.lastAt,
    days30: daysIn(ago(30), now.getTime()),
    daysPrev30: daysIn(ago(60), ago(30)),
    spend90: window.reduce((sum, p) => sum + p.amount, 0),
    visits90: new Set(window.map((p) => istDay(p.at))).size,
  };
}

export function activityOf(stats: Pick<VisitStats, "firstAt" | "lastAt" | "days30" | "daysPrev30">, now = new Date()): CustomerActivity {
  const daysSince = (at: Date) => (now.getTime() - at.getTime()) / DAY_MS;
  if (daysSince(stats.lastAt) >= TAG_RULES.lostDays) return "LOST";
  if (daysSince(stats.firstAt) < TAG_RULES.newDays) return "NEW";
  if (stats.days30 >= TAG_RULES.dailyDays) return "DAILY";
  const wasRegular = stats.daysPrev30 >= TAG_RULES.activeDays;
  if (wasRegular && (stats.days30 * 2 <= stats.daysPrev30 || daysSince(stats.lastAt) >= TAG_RULES.slippingGapDays)) return "SLIPPING";
  if (stats.days30 >= TAG_RULES.activeDays) return "ACTIVE";
  return "OCCASIONAL";
}

/** The smallest 90-day spend that makes the top 10% (at least one customer), or null with no spend. */
export function vipThreshold(spends: readonly number[]): number | null {
  const paying = spends.filter((spend) => spend > 0).sort((a, b) => b - a);
  if (paying.length === 0) return null;
  return paying[Math.ceil(paying.length * TAG_RULES.vipShare) - 1]!;
}

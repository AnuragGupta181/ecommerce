import { formatINR } from "@/lib/format";
import type { MembershipPlanOffer } from "@/lib/types";

/** "1 year", "6 months" or "45 days": how long a plan's bonus lasts, in the words a shopper uses. */
export function durationLabel(days: number): string {
  if (days >= 365 && days % 365 === 0) return days === 365 ? "1 year" : `${days / 365} years`;
  if (days >= 60 && days % 30 === 0) return `${days / 30} months`;
  return `${days} days`;
}

/** What the shopper pays and what they get to spend, from a plan's deposit and bonus (paise). */
export function membershipOffer(plan: MembershipPlanOffer) {
  const spendable = plan.deposit + plan.bonus;
  return {
    headline: plan.bonus > 0 ? `Pay ${formatINR(plan.deposit)}, get ${formatINR(spendable)}` : `Pay ${formatINR(plan.deposit)}, spend ${formatINR(spendable)}`,
    bonusLine: plan.bonus > 0 ? `${formatINR(plan.bonus)} bonus, valid for ${durationLabel(plan.durationDays)}` : null,
  };
}

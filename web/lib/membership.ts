import { formatINR } from "@/lib/format";
import type { MembershipPlanOffer, MembershipPurchase } from "@/lib/types";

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

/** What the purchase screen tells the customer for each stage of paying the shop. */
export function purchaseStatus(purchase: Pick<MembershipPurchase, "status" | "deposit" | "rejectReason"> & { vendor: { shopName: string } }) {
  const shop = purchase.vendor.shopName;
  switch (purchase.status) {
    case "PENDING":
      return { title: `Pay ${formatINR(purchase.deposit)} to ${shop}`, body: "Pay by UPI, then tap \"I have paid\" so the shop knows to look for it.", open: true };
    case "CLAIMED":
      return { title: `Waiting for ${shop}`, body: `You said you paid. ${shop} starts your membership once it sees the money.`, open: true };
    case "CONFIRMED":
      return { title: "Membership started", body: `You can spend it at ${shop}. It is under Shop memberships in your account.`, open: false };
    case "REJECTED":
      return { title: "Not confirmed", body: `${shop} said: ${purchase.rejectReason ?? "payment not received"}. Contact the shop if you paid.`, open: false };
    case "CANCELLED":
      return { title: "Cancelled", body: "Nothing was charged by the app.", open: false };
  }
}

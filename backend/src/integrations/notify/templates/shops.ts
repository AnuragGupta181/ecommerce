import { formatINR } from "../../../shared/utils/money.js";
import type { EmailContent } from "./types.js";

export function vendorSignupAdmin(shop: { shopName: string; ownerName: string; ownerPhone: string; address: string }, url: string): EmailContent {
  return {
    template: "vendor_signup",
    subject: `New vendor waiting for approval: ${shop.shopName}`,
    heading: `${shop.shopName} signed up`,
    details: [
      ["Owner", `${shop.ownerName} (${shop.ownerPhone})`],
      ["Address", shop.address],
    ],
    action: { label: "Review the shop", url },
  };
}

export function vendorSignupReceived(shopName: string): EmailContent {
  return {
    template: "vendor_signup_received",
    subject: "We received your shop application",
    heading: `${shopName} is waiting for approval`,
    lines: ["Thanks for signing up. We'll check your details and email you when your shop is approved.", "Customers can't see your shop until then."],
  };
}

export type VendorStatusEvent = "approve" | "reject" | "suspend" | "reactivate";

export function vendorStatus(event: VendorStatusEvent, shopName: string, reason: string | null | undefined, url: string): EmailContent {
  const copy = {
    approve: { subject: "Your shop is live", heading: `${shopName} is approved`, line: "Customers near you can now see your shop and order from it." },
    reject: { subject: "Your shop application", heading: `${shopName} was not approved`, line: `Reason: ${reason}` },
    suspend: { subject: "Your shop is suspended", heading: `${shopName} is suspended`, line: `Reason: ${reason}` },
    reactivate: { subject: "Your shop is live again", heading: `${shopName} is active again`, line: "Customers can order from you again." },
  }[event];
  return { template: `vendor_${event}`, subject: copy.subject, heading: copy.heading, lines: [copy.line], action: { label: "Open your portal", url } };
}

export function payoutPaid(payout: { number: string; shopName: string; netAmount: number; reference: string; orderCount: number; deliveryCount: number; commissionAmount: number }): EmailContent {
  return {
    template: "payout_paid",
    subject: `Settlement ${payout.number} completed`,
    heading: `Settlement ${payout.number}`,
    lines: [payout.netAmount >= 0 ? `We paid ${payout.shopName} ${formatINR(payout.netAmount)}.` : `Your payment of ${formatINR(-payout.netAmount)} to the platform is recorded.`],
    details: [
      ["Reference", payout.reference],
      ["Orders", String(payout.orderCount)],
      ["Subscription drops", String(payout.deliveryCount)],
      ["Commission", formatINR(payout.commissionAmount)],
    ],
  };
}

export function lowStock(shopName: string, items: string[], url: string): EmailContent {
  return { template: "low_stock", subject: `Low stock at ${shopName}`, heading: "These items are running low", lines: [items.join("\n")], action: { label: "Restock", url } };
}

export function subscriptionStockWarning(shopName: string, date: string, items: string[], url: string): EmailContent {
  return {
    template: "subscription_stock_warning",
    subject: `Restock for tomorrow's subscriptions (${date})`,
    heading: `${shopName} needs more stock for tomorrow`,
    lines: [items.join("\n")],
    action: { label: "Update stock", url },
  };
}

export function batchesExpired(shopName: string, items: string[], url: string): EmailContent {
  return {
    template: "batch_expired",
    subject: `Expired stock taken off sale at ${shopName}`,
    heading: "Remove these from the shelf and write them off",
    lines: [items.join("\n")],
    action: { label: "Write off stock", url },
  };
}

export function batchesExpiring(shopName: string, items: string[], url: string): EmailContent {
  return {
    template: "batch_expiring",
    subject: `Stock expiring soon at ${shopName}`,
    heading: "Sell these first or put an offer on them",
    lines: [items.join("\n")],
    action: { label: "Set an offer price", url },
  };
}

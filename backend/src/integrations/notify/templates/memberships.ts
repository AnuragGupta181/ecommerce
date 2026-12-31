import { formatINR } from "../../../shared/utils/money.js";
import type { EmailContent } from "./types.js";

export function membershipClaimedVendor(planName: string, deposit: number, reference?: string): EmailContent {
  return {
    template: "membership_upi_claimed",
    subject: "Membership payment to check",
    heading: `Check ${formatINR(deposit)} arrived in your UPI`,
    lines: [`A customer says they paid for the ${planName} membership${reference ? ` (ref ${reference})` : ""}.`, "Confirm it under Memberships once the money shows in your account."],
  };
}

export function membershipUpdate(customerName: string, title: string, message: string): EmailContent {
  return { template: "membership_update", subject: title, heading: title, greeting: `Hi ${customerName},`, lines: [message] };
}

export function membershipRejected(customerName: string, shopName: string, reason: string): EmailContent {
  return {
    template: "membership_rejected",
    subject: "Membership not confirmed",
    heading: "Your membership was not confirmed",
    greeting: `Hi ${customerName},`,
    lines: [`${shopName} could not confirm your membership payment.`],
    details: [["Reason", reason]],
    closing: ["Contact the shop if you paid."],
  };
}

export function counterCoins(customerName: string, message: string): EmailContent {
  return {
    template: "counter_coins",
    subject: "Your coins were updated",
    heading: "Coins at the counter",
    greeting: `Hi ${customerName},`,
    lines: [message, "Not you? Reply to our support address below."],
  };
}

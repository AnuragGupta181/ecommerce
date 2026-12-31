import { formatINR } from "../../../shared/utils/money.js";
import type { EmailContent } from "./types.js";

export function subscriptionNewVendor(sub: { summary: string; customerName: string; planName: string; expectedTotal: number }, url: string): EmailContent {
  return {
    template: "subscription_new_vendor",
    subject: `New subscriber: ${sub.planName}`,
    heading: `${sub.customerName} subscribed to ${sub.planName}`,
    lines: [sub.summary],
    details: [["Expected total", formatINR(sub.expectedTotal)]],
    action: { label: "Assign a delivery partner", url },
  };
}

export function subscriptionNewCustomer(sub: {
  number: string;
  customerName: string;
  planName: string;
  shopName: string;
  from: string;
  to: string;
  slot?: string | null;
  expectedTotal: number;
  instalments: { amount: number; dueDate: string }[];
}): EmailContent {
  return {
    template: "subscription_new_customer",
    subject: `Subscription ${sub.number} confirmed`,
    heading: "Your subscription is confirmed",
    greeting: `Hi ${sub.customerName},`,
    details: [
      ["Plan", `${sub.planName} from ${sub.shopName}`],
      ["Dates", `${sub.from} to ${sub.to}`],
      ["Time", sub.slot],
      ["Expected total", formatINR(sub.expectedTotal)],
      ["Payments", sub.instalments.map((row) => `${formatINR(row.amount)} by ${row.dueDate}`).join("\n")],
    ],
  };
}

export function subscriptionReminder(customerName: string, deliveries: string[]): EmailContent {
  return {
    template: "subscription_reminder",
    subject: "Your deliveries tomorrow",
    heading: "This is coming tomorrow",
    greeting: `Hi ${customerName},`,
    lines: [deliveries.join("\n"), "Not home? Skip the day in the app before 8 pm tonight."],
  };
}

export function subscriptionInstalmentDue(number: string, shopName: string, amount: number): EmailContent {
  return {
    template: "subscription_instalment_due",
    subject: `Payment due tomorrow for ${number}`,
    heading: `${formatINR(amount)} is due tomorrow`,
    lines: [`For your subscription with ${shopName}.`, "Pay the shop or your delivery partner in cash or UPI."],
  };
}

/** `amount` is negative for a refund; `balance` is negative when the customer is in credit. */
export function subscriptionPayment(pay: { receipt: string; amount: number; method: string; customerName: string; number: string; planName: string; shopName: string; balance: number }): EmailContent {
  const refund = pay.amount < 0;
  return {
    template: "subscription_payment",
    subject: `${refund ? "Refund issued" : "Payment received"}: ${pay.receipt}`,
    heading: refund ? "Your refund" : "Thanks for your payment",
    greeting: `Hi ${pay.customerName},`,
    details: [
      ["Receipt", pay.receipt],
      ["Amount", `${formatINR(Math.abs(pay.amount))} by ${pay.method.toLowerCase()}`],
      ["Subscription", `${pay.number} (${pay.planName}) at ${pay.shopName}`],
      ["Balance", pay.balance > 0 ? `${formatINR(pay.balance)} due` : pay.balance < 0 ? `${formatINR(-pay.balance)} in credit` : "Fully paid so far"],
    ],
  };
}

export function subscriptionMissed(sub: { customerName: string; planName: string; shopName: string; date: string; note: string }): EmailContent {
  return {
    template: "subscription_missed",
    subject: `Delivery missed on ${sub.date}`,
    heading: "We couldn't make your delivery",
    greeting: `Hi ${sub.customerName},`,
    details: [
      ["Plan", `${sub.planName} from ${sub.shopName}`],
      ["Date", sub.date],
      ["Shop's note", sub.note],
    ],
    closing: ["You are not charged for a missed delivery."],
  };
}

export function subscriptionCancelledVendor(sub: { number: string; customerName: string; planName: string; reason: string }): EmailContent {
  return {
    template: "subscription_cancelled",
    subject: `Subscription ${sub.number} cancelled`,
    heading: `${sub.customerName} cancelled ${sub.planName}`,
    details: [["Reason", sub.reason]],
  };
}

export function subscriptionCancelledCustomer(sub: { number: string; customerName: string; planName: string; shopName: string }): EmailContent {
  return {
    template: "subscription_cancelled_customer",
    subject: `Subscription ${sub.number} cancelled`,
    heading: "Your subscription is cancelled",
    greeting: `Hi ${sub.customerName},`,
    lines: [`${sub.planName} from ${sub.shopName} is cancelled. Future deliveries will not come.`, "Any money left in your subscription stays on record; ask the shop to return it."],
  };
}

/** The link is the rider's only login, so it stays out of the delivery log. */
export function riderScheduleLink(riderName: string, shopName: string, url: string): EmailContent {
  return {
    template: "rider_schedule_link",
    subject: `Your delivery schedule for ${shopName}`,
    heading: "Here is your delivery plan",
    greeting: `Hi ${riderName},`,
    lines: ["Open this link every morning to see today's drops and the whole month, with each customer's phone and map.", "Call the customer to confirm before you go. Keep the link private."],
    action: { label: "Open my schedule", url },
    sensitive: true,
  };
}

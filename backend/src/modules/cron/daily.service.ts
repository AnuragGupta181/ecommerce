import { env } from "../../config/env.js";
import { formatINR } from "../../shared/utils/money.js";
import { prisma } from "../../infra/db/prisma.js";
import { createInAppNotification, sendNotice } from "../../integrations/notify/index.js";
import { addDays, todayIST } from "../pricing/subscription.js";
import { expireBatches, expiringBatches } from "../branch-stock/branch-stock.service.js";
import { expiryAlertDue } from "../branch-stock/fefo.js";
import { sweepPickups } from "../orders/pickup.service.js";
import { rebuildAllCustomerStats } from "../customers/customer-tags.service.js";
import { expireMemberships } from "../memberships/memberships.service.js";
import { nightlyReindex } from "../search/search-index.service.js";
import { retrySearchTags } from "../search/search-profile.service.js";
import { rollUpSearchTerms } from "../search/search-terms.service.js";
import { loadLedger } from "../subscriptions/ledger.js";
import { toDbDate } from "../subscriptions/subscription-dates.js";
import { claimRun, failRun, finishRun, runStep } from "./cron-run.js";

/**
 * The once-a-day job (Vercel Cron, 18:00 IST). Runs at most once per IST day across every
 * instance and retry (CronRun row). Parts run one by one and are recorded as they finish, so a
 * retry after a crash resumes at the failed part instead of repeating reminders.
 */
export async function runDaily(now = new Date()) {
  const today = todayIST(now);
  const tomorrow = addDays(today, 1);
  const run = await claimRun("daily", today, now);
  if (!run) return { today, tomorrow, skipped: "Already done today or running elsewhere" };

  try {
    const result = {
      today,
      tomorrow,
      reminders: await runStep(run, "reminders", () => remindTomorrowsDeliveries(tomorrow)),
      stockWarnings: await runStep(run, "stockWarnings", () => warnStockForTomorrow(tomorrow)),
      instalmentReminders: await runStep(run, "instalmentReminders", () => remindInstalments(tomorrow)),
      completed: await runStep(run, "completed", () => completeFinishedSubscriptions(today)),
      expiredBatches: await runStep(run, "expiredBatches", () => retireExpiredBatches(today)),
      expiryAlerts: await runStep(run, "expiryAlerts", () => warnExpiringBatches(today)),
      pickups: await runStep(run, "pickups", () => sweepPickups(now)),
      memberships: await runStep(run, "memberships", () => expireMemberships(now)),
      customerStats: await runStep(run, "customerStats", () => rebuildAllCustomerStats(now)),
      searchTags: await runStep(run, "searchTags", () => retrySearchTags()),
      // After tagging, so tonight's new tags are in the rebuilt index.
      searchIndex: await runStep(run, "searchIndex", () => nightlyReindex()),
      searchTerms: await runStep(run, "searchTerms", () => rollUpSearchTerms(now)),
    };
    await finishRun(run, result);
    return result;
  } catch (error) {
    await failRun(run, error);
    throw error;
  }
}

async function remindTomorrowsDeliveries(tomorrow: string) {
  const rows = await prisma.subscriptionDelivery.findMany({
    where: { date: toDbDate(tomorrow), status: "SCHEDULED", subscription: { status: "ACTIVE" } },
    select: {
      quantity: true,
      subscription: { select: { slot: true, user: { select: { id: true, name: true, email: true } }, plan: { select: { name: true } }, vendor: { select: { shopName: true } } } },
    },
  });
  const byUser = new Map<string, { user: { id: string; name: string; email: string }; lines: string[] }>();
  for (const row of rows) {
    const entry = byUser.get(row.subscription.user.id) ?? { user: row.subscription.user, lines: [] };
    entry.lines.push(`• ${row.subscription.plan.name} from ${row.subscription.vendor.shopName}${row.subscription.slot ? `, ${row.subscription.slot}` : ""}`);
    byUser.set(row.subscription.user.id, entry);
  }
  for (const { user, lines } of byUser.values()) {
    await Promise.all([
      createInAppNotification(user.id, "SUBSCRIPTION", "Delivery tomorrow", lines.join("\n")),
      sendNotice({
        recipientType: "CUSTOMER",
        to: user.email,
        template: "subscription_reminder",
        subject: "Your deliveries tomorrow",
        heading: `Hi ${user.name}, this is coming tomorrow`,
        lines: [lines.join("\n"), "Not home? Skip the day in the app before 8 pm tonight."],
      }),
    ]);
  }
  return byUser.size;
}

/** Tomorrow's subscription need per listing vs. what the shop has, so the vendor restocks tonight. */
async function warnStockForTomorrow(tomorrow: string) {
  const needs = await prisma.subscriptionDelivery.findMany({
    where: { date: toDbDate(tomorrow), status: "SCHEDULED", subscription: { status: "ACTIVE" } },
    select: { quantity: true, subscription: { select: { vendorId: true, plan: { select: { listingId: true } } } } },
  });
  const needByListing = new Map<string, { vendorId: string; need: number }>();
  for (const row of needs) {
    const key = row.subscription.plan.listingId;
    const entry = needByListing.get(key) ?? { vendorId: row.subscription.vendorId, need: 0 };
    entry.need += row.quantity;
    needByListing.set(key, entry);
  }
  const listings = await prisma.branchVariantStock.findMany({
    where: { id: { in: [...needByListing.keys()] } },
    select: { id: true, stock: true, variant: { select: { label: true, product: { select: { name: true } } } }, branch: { select: { name: true } } },
  });
  const shortByVendor = new Map<string, string[]>();
  for (const listing of listings) {
    const entry = needByListing.get(listing.id)!;
    if (listing.stock >= entry.need) continue;
    const lines = shortByVendor.get(entry.vendorId) ?? [];
    lines.push(`• ${listing.variant.product.name}${listing.variant.label !== "Default" ? ` (${listing.variant.label})` : ""} at ${listing.branch.name}: need ${entry.need}, have ${listing.stock}`);
    shortByVendor.set(entry.vendorId, lines);
  }
  for (const [vendorId, lines] of shortByVendor) {
    const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { email: true, shopName: true } });
    await sendNotice({
      recipientType: "VENDOR",
      to: vendor?.email,
      template: "subscription_stock_warning",
      subject: `Restock for tomorrow's subscriptions (${tomorrow})`,
      heading: `${vendor?.shopName ?? "Your shop"} needs more stock for tomorrow`,
      lines: [lines.join("\n"), `Update stock: ${env.PORTAL_URL}/vendor/stock`],
    });
  }
  return shortByVendor.size;
}

async function remindInstalments(tomorrow: string) {
  const due = await prisma.subscriptionInstalment.findMany({
    where: { dueDate: toDbDate(tomorrow), subscription: { status: "ACTIVE" } },
    select: { amount: true, subscription: { select: { id: true, number: true, user: { select: { name: true, email: true } }, vendor: { select: { shopName: true } } } } },
  });
  let sent = 0;
  for (const instalment of due) {
    const ledger = await loadLedger(prisma, instalment.subscription.id);
    const unpaid = ledger.instalments.find((row) => row.dueDate === tomorrow && row.status !== "PAID");
    if (!unpaid) continue;
    sent += 1;
    await sendNotice({
      recipientType: "CUSTOMER",
      to: instalment.subscription.user.email,
      template: "subscription_instalment_due",
      subject: `Payment due tomorrow for ${instalment.subscription.number}`,
      heading: `${formatINR(unpaid.amount)} is due tomorrow`,
      lines: [`For your subscription with ${instalment.subscription.vendor.shopName}.`, "Pay the shop or your delivery partner in cash or UPI."],
    });
  }
  return sent;
}

async function completeFinishedSubscriptions(today: string) {
  const { count } = await prisma.subscription.updateMany({ where: { status: "ACTIVE", endDate: { lt: toDbDate(today) } }, data: { status: "COMPLETED" } });
  return count;
}

async function emailVendors(byVendor: Map<string, string[]>, template: string, subject: string, heading: string, footer: string) {
  for (const [vendorId, lines] of byVendor) {
    const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { email: true, shopName: true } });
    await sendNotice({ recipientType: "VENDOR", to: vendor?.email, template, subject: `${subject} at ${vendor?.shopName ?? "your shop"}`, heading, lines: [lines.join("\n"), footer] });
  }
}

const batchLabel = (batchNo: string | null) => (batchNo ? `batch ${batchNo}` : "a batch");

/** Takes yesterday's expiries off sale and tells each shop what to pull from the shelf. */
async function retireExpiredBatches(today: string) {
  const expired = await expireBatches(today);
  const listings = await prisma.branchVariantStock.findMany({
    where: { id: { in: expired.map((row) => row.listingId) } },
    select: { id: true, variant: { select: { label: true, product: { select: { name: true } } } }, branch: { select: { name: true } } },
  });
  const nameOf = new Map(listings.map((row) => [row.id, `${row.variant.product.name}${row.variant.label !== "Default" ? ` (${row.variant.label})` : ""} at ${row.branch.name}`]));
  const byVendor = new Map<string, string[]>();
  for (const row of expired) {
    const lines = byVendor.get(row.vendorId) ?? [];
    lines.push(`• ${nameOf.get(row.listingId)}: ${row.quantity} units, ${batchLabel(row.batchNo)}, expired ${row.expiryDate}`);
    byVendor.set(row.vendorId, lines);
  }
  await emailVendors(byVendor, "batch_expired", "Expired stock taken off sale", "Remove these from the shelf and write them off", `Write off: ${env.PORTAL_URL}/vendor/stock`);
  return expired.length;
}

/** Warns each shop when a batch enters its alert window, then 3 days, 1 day and on the last day. */
async function warnExpiringBatches(today: string) {
  const [batches, vendors] = await Promise.all([expiringBatches({}, undefined, today), prisma.vendor.findMany({ where: { status: "APPROVED" }, select: { id: true, expiryAlertDays: true } })]);
  const windowOf = new Map(vendors.map((vendor) => [vendor.id, vendor.expiryAlertDays]));
  const byVendor = new Map<string, string[]>();
  let count = 0;
  for (const batch of batches) {
    if (!expiryAlertDue(batch.daysLeft, windowOf.get(batch.vendorId) ?? 0)) continue;
    count += 1;
    const when = batch.daysLeft === 0 ? "last day to sell is today" : `expires in ${batch.daysLeft} day${batch.daysLeft === 1 ? "" : "s"} (${batch.expiryDate})`;
    const lines = byVendor.get(batch.vendorId) ?? [];
    lines.push(`• ${batch.product} at ${batch.branch.name}: ${batch.qtyLeft} units, ${batchLabel(batch.batchNo)}, ${when}${batch.status === "ON_HOLD" ? ", on hold" : ""}`);
    byVendor.set(batch.vendorId, lines);
  }
  await emailVendors(byVendor, "batch_expiring", "Stock expiring soon", "Sell these first or put an offer on them", `Set an offer price: ${env.PORTAL_URL}/vendor/stock`);
  return count;
}


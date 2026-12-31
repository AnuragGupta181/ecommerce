import { AppError } from "../../shared/errors/app-error.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { createInAppNotification, inBackground, sendCustomerNotice, sendWhatsAppText } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { refreshCustomerStats, tagsFor } from "../customers/customer-tags.service.js";
import { openMembership, spendMembershipAtCounter, summaryOf } from "../memberships/memberships.service.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { applyListingStockChange, lockListings, sellableTiers } from "../branch-stock/branch-stock.service.js";
import type { StockChangeResult } from "../branch-stock/branch-stock.types.js";
import { batchCostTotal, unitCost } from "../branch-stock/fefo.js";
import { adoptBillSeq, billPrefixOf, financialYear, lastBillSeq, nextBillNumber, parseBillNumber } from "../documents/numbering.js";
import { notifyLowStock } from "../orders/order-events.js";
import { counterCoinsEarned, counterCoinsRedeemable, PAISE_PER_COIN, priceCounterBill, priceTiers, settlePayments, withoutFirst, type CounterExtra, type CounterLine } from "../pricing/pricing.js";
import { todayIST } from "../pricing/subscription.js";
import { changeCoins } from "../coins/coins.service.js";
import { getSettings } from "../settings/settings.service.js";
import { isOwner, ownerApproval } from "../vendors/owner-pin.service.js";
import { toE164 } from "../../shared/utils/phone.js";
import type { PriceTier } from "../pricing/pricing.types.js";
import type { CounterQuoteInput, CounterSaleInput } from "./counter-sales.schema.js";

/**
 * The counter (POS): prices a bag with the same FEFO batches and pricing.ts rules as online
 * checkout, and saves it as a bill. Stock leaves through branch-stock.service.ts.
 */

type LineMeta = { listingId: string; unit: CounterLine["unit"]; productName: string; variantLabel: string; hsnCode: string | null; gstRateBps: number; override: boolean; lowered: boolean };
type ExtraMeta = { extraId: string; name: string; hsnCode: string | null; gstRateBps: number; price: number };

async function loadBill(db: Db, vendorId: string, input: CounterQuoteInput, { offline = false } = {}) {
  const branch = await db.branch.findFirst({ where: { id: input.branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { id: true, slug: true, billPrefix: true, gstScheme: true, staffMaxDiscountBps: true } });
  const listingIds = [...new Set(input.items.map((item) => item.listingId))];
  const listings = await db.branchVariantStock.findMany({
    where: { id: { in: listingIds }, branchId: input.branchId },
    select: { id: true, price: true, mrp: true, variant: { select: { label: true, unit: true, product: { select: { name: true, gstRateBps: true, hsnCode: true } } } } },
  });
  if (listings.length !== listingIds.length) throw AppError.badRequest("An item on this bill is not sold at this shop");
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const stock = await sellableTiers(db, listings);

  const lines: CounterLine[] = [];
  const meta = new Map<string, LineMeta>();
  const shortfall = new Map<string, number>();
  input.items.forEach((item, index) => {
    const listing = byId.get(item.listingId)!;
    let left = stock.get(listing.id) ?? [];
    const key = `l${index}`;
    // Offline the goods already left the shop: a shortfall is priced as charged and reconciled after.
    const onHand = left.reduce((sum, tier) => sum + tier.quantity, 0);
    if (offline && onHand < item.quantity) left = [...left, { quantity: item.quantity - onHand, price: listing.price, mrp: listing.mrp }];
    lines.push({ key, unit: listing.variant.unit, quantity: item.quantity, stock: left, gstRateBps: listing.variant.product.gstRateBps, priceOverride: item.price, discount: item.discount });
    // A second line for the same item sees only what the first one left.
    stock.set(listing.id, withoutFirst(left, item.quantity));
    shortfall.set(key, Math.max(0, item.quantity - onHand));
    meta.set(key, {
      listingId: listing.id,
      unit: listing.variant.unit,
      productName: listing.variant.product.name,
      variantLabel: listing.variant.label,
      hsnCode: listing.variant.product.hsnCode,
      gstRateBps: listing.variant.product.gstRateBps,
      override: item.price !== undefined,
      lowered: item.price !== undefined && item.price < listing.price,
    });
  });

  const extraIds = [...new Set(input.extras.map((extra) => extra.extraId))];
  const extraRows = await db.vendorExtra.findMany({ where: { id: { in: extraIds }, vendorId, isActive: true } });
  if (extraRows.length !== extraIds.length) throw AppError.badRequest("An extra on this bill is not available");
  const extraById = new Map(extraRows.map((row) => [row.id, row]));
  const extras: CounterExtra[] = [];
  const extraMeta = new Map<string, ExtraMeta>();
  input.extras.forEach((entry, index) => {
    const row = extraById.get(entry.extraId)!;
    const key = `e${index}`;
    extras.push({ key, price: row.price, quantity: entry.quantity, gstRateBps: row.gstRateBps });
    extraMeta.set(key, { extraId: row.id, name: row.name, hsnCode: row.hsnCode, gstRateBps: row.gstRateBps, price: row.price });
  });

  const bill = priceCounterBill({ lines, extras, billDiscount: input.billDiscount, showGst: vendor.gstScheme === "REGULAR" });
  return { vendor, lines, extras, meta, extraMeta, bill, shortfall };
}

/** Live bill for the bag on screen. */
export async function quoteCounterBill(vendorId: string, input: CounterQuoteInput) {
  const { vendor, lines, meta, extraMeta, bill } = await loadBill(prisma, vendorId, input);
  return {
    gstScheme: vendor.gstScheme,
    ...bill,
    lines: bill.lines.map((line, index) => ({ ...line, ...meta.get(line.key)!, quantity: lines[index]!.quantity })),
    extras: bill.extras.map((extra) => ({ ...extra, ...extraMeta.get(extra.key)! })),
  };
}

const sameTiers = (a: PriceTier[], b: PriceTier[]) => a.length === b.length && a.every((tier, index) => tier.quantity === b[index]!.quantity && tier.price === b[index]!.price && tier.mrp === b[index]!.mrp);

async function existingBill(vendorId: string, clientId: string | undefined) {
  if (!clientId) return null;
  const sale = await prisma.counterSale.findUnique({ where: { vendorId_clientId: { vendorId, clientId } }, select: { id: true } });
  return sale ? getCounterSale(vendorId, sale.id) : null;
}

/** Saves a counter bill. A repeated `clientId` returns the first bill instead of billing twice. */
export async function createCounterBill(vendorId: string, input: CounterSaleInput, actor: AuditActor) {
  const previous = await existingBill(vendorId, input.clientId);
  if (previous) return previous;
  // Checked before the transaction, so a wrong PIN is counted even though the bill is refused.
  const approval = input.ownerPin ? await ownerApproval(vendorId, actor, input.ownerPin, "This discount") : (await isOwner(actor)) ? { approvedBy: "OWNER" as const } : null;
  const lowStock: StockChangeResult[] = [];
  let coinAlert: CoinAlert | null = null;

  let saleId: string;
  try {
    saleId = await prisma.$transaction(async (tx) => {
      // Lock first, so the batches priced are the ones the bill takes.
      await lockListings(tx, input.items.map((item) => item.listingId));
      const { vendor, lines, extras, meta, extraMeta, bill, shortfall } = await loadBill(tx, vendorId, input, { offline: input.offline });
      const failed = bill.lines.find((line) => line.error);
      if (failed) throw new AppError(failed.error === "Price cannot be above MRP" ? "BAD_REQUEST" : "OUT_OF_STOCK", `${meta.get(failed.key)!.productName}: ${failed.error}`, { line: Number(failed.key.slice(1)) });
      // Staff give discounts up to the owner's limit, and never lower a price, without the owner's PIN.
      // An offline bill already happened at the counter, so it is recorded, not stopped.
      const discount = bill.lineDiscount + bill.billDiscount;
      const overLimit = discount * 10_000 > vendor.staffMaxDiscountBps * bill.itemsGross || [...meta.values()].some((line) => line.lowered);
      if (overLimit && !approval && !input.offline) throw new AppError("PIN_REQUIRED", "This discount or price needs the owner's PIN", { needsPin: true });
      if (input.expectedTotal !== undefined && input.expectedTotal !== bill.total) {
        throw new AppError("PRICE_CHANGED", "The bill total changed. Check it and take payment again.", { total: bill.total });
      }
      const payments = input.payments ?? (bill.total > 0 ? [{ mode: input.method, amount: bill.total }] : []);
      const settled = settlePayments(bill.total, payments, input.cashTendered);
      if ("error" in settled) throw AppError.badRequest(settled.error);

      // Coins: the cashier fetched the customer by phone and asked; no OTP (ADR 0005), so the
      // customer gets a WhatsApp alert and every use is capped and audited.
      const phone = input.customerPhone ? toE164(input.customerPhone) : null;
      const customer = phone ? await tx.user.findUnique({ where: { phone }, select: { id: true, name: true, role: true, coinBalance: true, isBlocked: true } }) : null;
      const settings = await getSettings(tx);
      const coinPaise = payments.filter((part) => part.mode === "COINS").reduce((sum, part) => sum + part.amount, 0);
      if (coinPaise % PAISE_PER_COIN !== 0) throw AppError.badRequest("Coins pay whole rupees");
      const coinsUsed = coinPaise / PAISE_PER_COIN;
      if (coinsUsed > 0) {
        if (!customer || customer.role !== "CUSTOMER" || customer.isBlocked) throw AppError.badRequest("Coins need the phone number of the customer's GroLo account");
        const cap = counterCoinsRedeemable({ total: bill.total, balance: customer.coinBalance, maxPercent: settings.coinMaxRedeemPercent, maxPerBill: settings.counterCoinMaxPerBill });
        if (coinsUsed > cap) throw AppError.badRequest(`At most ${cap} coins can be used on this bill`);
      }

      let number: string;
      if (input.offline) {
        const parsed = parseBillNumber(input.number!);
        if (!parsed || parsed.series !== input.series || parsed.prefix !== billPrefixOf(vendor) || parsed.fy !== financialYear(input.soldAt)) {
          throw AppError.badRequest(`Bill number ${input.number} does not match this shop, device series and financial year`);
        }
        await adoptBillSeq(tx, vendorId, parsed.fy, parsed.series, parsed.seq);
        number = input.number!;
      } else {
        number = await nextBillNumber(tx, vendor, input.series);
      }
      const created = await tx.counterSale.create({
        data: {
          number,
          vendorId,
          branchId: input.branchId,
          customerName: input.customerName,
          customerPhone: phone,
          customerUserId: customer?.role === "CUSTOMER" ? customer.id : null,
          coinsUsed,
          total: bill.total,
          method: settled.primary === "COINS" || settled.primary === "MEMBERSHIP" ? "OTHER" : settled.primary,
          clientId: input.clientId,
          series: input.series,
          offline: input.offline,
          syncedAt: input.offline ? new Date() : null,
          ...(input.offline && input.soldAt ? { createdAt: input.soldAt } : {}),
          gstScheme: vendor.gstScheme,
          itemsGross: bill.itemsGross,
          lineDiscount: bill.lineDiscount,
          billDiscount: bill.billDiscount,
          extrasTotal: bill.extrasTotal,
          itemsMrp: bill.itemsMrp,
          taxable: bill.taxable,
          cgst: bill.cgst,
          sgst: bill.sgst,
          roundOff: bill.roundOff,
          cashTendered: input.cashTendered,
          changeDue: settled.changeDue,
          createdById: actor.id,
          payments: { create: payments.map((part) => ({ mode: part.mode, amount: part.amount, reference: "reference" in part ? part.reference : undefined })) },
        },
      });

      for (const [index, line] of bill.lines.entries()) {
        const info = meta.get(line.key)!;
        const missing = shortfall.get(line.key) ?? 0;
        const taking = lines[index]!.quantity - missing;
        if (missing > 0) await tx.stockMismatch.create({ data: { vendorId, listingId: info.listingId, counterSaleId: created.id, quantity: missing } });
        const change = await applyListingStockChange(tx, {
          listingId: info.listingId,
          delta: -taking,
          type: "COUNTER_SALE",
          reason: `Counter bill ${number}`,
          counterSaleId: created.id,
          actorId: actor.id,
        });
        if (change?.crossedLow) lowStock.push(change);
        const splits = change?.batches ?? [];
        // Cannot happen under the lock; refuse rather than bill prices nobody saw.
        if (!info.override && !sameTiers(priceTiers(splits.map((split) => ({ quantity: split.quantity, price: split.unitPrice, mrp: split.unitMrp }))), line.parts)) {
          throw new AppError("PRICE_CHANGED", "Stock changed while billing. Check the bill again.", { total: bill.total });
        }
        // Units sold beyond stock have no batch, so their cost is unknown.
        const costTotal = missing > 0 ? null : batchCostTotal(splits, info.unit);
        await tx.counterSaleItem.create({
          data: {
            saleId: created.id,
            kind: "ITEM",
            listingId: info.listingId,
            unit: info.unit,
            productName: info.productName,
            variantLabel: info.variantLabel,
            hsnCode: info.hsnCode,
            gstRateBps: info.gstRateBps,
            price: line.parts[0]!.price,
            mrp: line.parts[0]!.mrp,
            tiers: line.parts,
            discount: line.lineDiscount + line.billDiscount,
            taxable: line.taxable,
            tax: line.cgst + line.sgst,
            costTotal,
            costPrice: unitCost(costTotal, lines[index]!.quantity, info.unit),
            quantity: lines[index]!.quantity,
            lineTotal: line.total,
          },
        });
      }
      for (const [index, extra] of bill.extras.entries()) {
        const info = extraMeta.get(extra.key)!;
        await tx.counterSaleItem.create({
          data: {
            saleId: created.id,
            kind: "EXTRA",
            extraId: info.extraId,
            productName: info.name,
            variantLabel: "",
            hsnCode: info.hsnCode,
            gstRateBps: info.gstRateBps,
            price: info.price,
            quantity: extras[index]!.quantity,
            lineTotal: extra.total,
            taxable: extra.taxable,
            tax: extra.cgst + extra.sgst,
            costTotal: 0,
          },
        });
      }
      if (coinsUsed > 0) {
        await changeCoins(tx, { userId: customer!.id, amount: -coinsUsed, type: "REDEEM", counterSaleId: created.id, note: `Used at the counter, bill ${number}` });
      }
      // Membership: the customer's deposit, and the shop's bonus up to a share of the bill.
      const memberPaise = payments.filter((part) => part.mode === "MEMBERSHIP").reduce((sum, part) => sum + part.amount, 0);
      const member = memberPaise > 0
        ? await spendMembershipAtCounter(tx, { vendorId, phone, amount: memberPaise, total: bill.total, saleId: created.id, number, branchId: input.branchId, series: input.series, actorId: actor.id })
        : null;
      // The bonus is the shop's own money, so it earns no coins; the deposit was paid in money.
      const coinsEarned = phone ? await creditCounterCoins(tx, { vendorId, saleId: created.id, number, phone, customer, actorId: actor.id, paidInMoney: bill.total - coinPaise - (member?.bonus ?? 0), settings }) : 0;
      if (coinsEarned > 0) await tx.counterSale.update({ where: { id: created.id }, data: { coinsEarned } });
      if (phone && (coinsUsed > 0 || coinsEarned > 0)) coinAlert = { phone, userId: customer?.role === "CUSTOMER" ? customer.id : null, coinsUsed, coinsEarned, number, registered: customer?.role === "CUSTOMER" };

      await audit(tx, actor, {
        action: "counter_sale.create",
        entity: "counter_sale",
        entityId: created.id,
        vendorId,
        data: { number, total: bill.total, lineDiscount: bill.lineDiscount, billDiscount: bill.billDiscount, payments, coinsUsed, membership: member ? { bonus: member.bonus, deposit: member.deposit } : null, customerPhone: phone, approvedBy: overLimit ? (approval?.approvedBy ?? "OFFLINE") : null },
      });
      return created.id;
    });
  } catch (error) {
    // Two devices sent the same bill at once: the other one won the unique (vendorId, clientId).
    const raced = await existingBill(vendorId, input.clientId);
    if (raced) return raced;
    throw error;
  }

  inBackground(() => notifyLowStock(vendorId, lowStock));
  const alert = coinAlert as CoinAlert | null;
  if (alert) inBackground(() => notifyCounterCoins(vendorId, alert));
  const sale = await getCounterSale(vendorId, saleId);
  if (sale.customerPhone || sale.customerUserId) inBackground(() => refreshCustomerStats(vendorId, { userId: sale.customerUserId, phone: sale.customerPhone }));
  return sale;
}

type CoinAlert = { phone: string; userId: string | null; coinsUsed: number; coinsEarned: number; number: string; registered: boolean };

/**
 * Coins for a counter bill: to the account behind the phone, or held as pending coins until that
 * number signs up. Shop staff and the cashier never earn on their own counter.
 */
async function creditCounterCoins(
  tx: Db,
  { vendorId, saleId, number, phone, customer, actorId, paidInMoney, settings }: { vendorId: string; saleId: string; number: string; phone: string; customer: { id: string; role: string } | null; actorId: string; paidInMoney: number; settings: { coinEarnPer100: number; counterCoinDailyEarnCap: number } },
) {
  if (customer && customer.role !== "CUSTOMER") return 0;
  const cashier = await tx.user.findUnique({ where: { id: actorId }, select: { phone: true } });
  if (cashier?.phone === phone) return 0;
  const staff = await tx.user.count({ where: { phone, vendorId } });
  if (staff > 0) return 0;
  const dayStart = new Date(`${todayIST()}T00:00:00+05:30`);
  const today = await tx.counterSale.aggregate({ where: { vendorId, customerPhone: phone, createdAt: { gte: dayStart }, id: { not: saleId } }, _sum: { coinsEarned: true } });
  const earned = counterCoinsEarned({ paidInMoney, earnPer100: settings.coinEarnPer100, earnedToday: today._sum.coinsEarned ?? 0, dailyCap: settings.counterCoinDailyEarnCap });
  if (earned === 0) return 0;
  if (customer) await changeCoins(tx, { userId: customer.id, amount: earned, type: "EARN", counterSaleId: saleId, note: `Earned at the counter, bill ${number}` });
  else await tx.pendingCoins.create({ data: { phone, vendorId, counterSaleId: saleId, amount: earned } });
  return earned;
}

async function notifyCounterCoins(vendorId: string, alert: CoinAlert) {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { shopName: true } });
  const shop = vendor?.shopName ?? "the shop";
  const parts = [alert.coinsUsed ? `${alert.coinsUsed} coins used` : null, alert.coinsEarned ? `${alert.coinsEarned} coins earned` : null].filter(Boolean).join(" and ");
  const text = alert.registered
    ? `GroLo: ${parts} at ${shop} on bill ${alert.number}. Not you? Reply to this message.`
    : `GroLo: you earned ${alert.coinsEarned} coins at ${shop}. Sign up on the GroLo app with this number to get them.`;
  await sendWhatsAppText({ recipientType: "CUSTOMER", to: alert.phone, template: "counter_coins", text });
  if (!alert.userId) return;
  const message = `${parts} at ${shop}, bill ${alert.number}.`;
  await createInAppNotification(alert.userId, "PROMO", "Coins at the counter", message);
  await sendCustomerNotice(alert.userId, (name) => emails.memberships.counterCoins(name, message));
}

/** The cashier types the customer's phone: who it is (first name only) and what they can use. */
export async function posCustomer(vendorId: string, rawPhone: string, total: number) {
  const phone = toE164(rawPhone);
  const [customer, pending, settings] = await Promise.all([
    prisma.user.findUnique({ where: { phone }, select: { id: true, name: true, role: true, coinBalance: true, isBlocked: true } }),
    prisma.pendingCoins.aggregate({ where: { phone, claimedAt: null }, _sum: { amount: true } }),
    getSettings(),
  ]);
  const registered = !!customer && customer.role === "CUSTOMER" && !customer.isBlocked;
  const [tags, membership] = await Promise.all([tagsFor(prisma, vendorId, customer?.role === "CUSTOMER" ? customer.id : phone), openMembership(prisma, vendorId, phone)]);
  const [first = "", last = ""] = (customer?.name ?? "").trim().split(/\s+/);
  return {
    phone,
    registered,
    /** "Rahul S." so the cashier can ask, without showing the full name. */
    name: registered ? `${first}${last ? ` ${last[0]}.` : ""}` : null,
    coinBalance: registered ? customer!.coinBalance : 0,
    redeemable: registered ? counterCoinsRedeemable({ total, balance: customer!.coinBalance, maxPercent: settings.coinMaxRedeemPercent, maxPerBill: settings.counterCoinMaxPerBill }) : 0,
    pendingCoins: pending._sum.amount ?? 0,
    /** How this customer buys at this shop; null for someone who never bought here. */
    tags: tags ? { activity: tags.activity, vip: tags.vip, lastAt: tags.lastAt, visits90: tags.visits90 } : null,
    /** The shop's membership on this phone (works without an app account). */
    membership: membership ? summaryOf(membership, total) : null,
  };
}

export async function getCounterSale(vendorId: string, id: string) {
  const sale = await prisma.counterSale.findFirst({
    where: { id, vendorId },
    include: {
      items: { orderBy: [{ kind: "asc" }, { id: "asc" }] },
      payments: true,
      vendor: { select: { shopName: true, address: true, phone: true, gstin: true, gstScheme: true } },
    },
  });
  if (!sale) throw AppError.notFound("Bill");
  const [branch, returns] = await Promise.all([
    prisma.branch.findUnique({ where: { id: sale.branchId }, select: { name: true, address: true, city: true, pincode: true } }),
    prisma.counterReturn.findMany({ where: { saleId: sale.id }, orderBy: { createdAt: "asc" }, select: { id: true, number: true, refundTotal: true, refundMode: true, createdAt: true } }),
  ]);
  return { ...sale, branch, returns };
}

/** Everything the POS needs to scan and search offline: every listing of the branch. */
export async function posCatalog(vendorId: string, branchId: string) {
  const branch = await prisma.branch.findFirst({ where: { id: branchId, vendorId }, select: { id: true } });
  if (!branch) throw AppError.notFound("Branch");
  const rows = await prisma.branchVariantStock.findMany({
    where: { branchId, variant: { isActive: true, product: { isActive: true } } },
    orderBy: { variant: { product: { name: "asc" } } },
    select: {
      id: true,
      price: true,
      mrp: true,
      offerPrice: true,
      offerMrp: true,
      offerQty: true,
      costPrice: true,
      stock: true,
      barcode: true,
      variant: {
        select: {
          sku: true,
          barcode: true,
          label: true,
          unit: true,
          product: { select: { name: true, gstRateBps: true, hsnCode: true, tracksExpiry: true, images: { take: 1, orderBy: { sortOrder: "asc" }, select: { url: true } } } },
        },
      },
    },
  });
  return rows.map((row) => ({
    listingId: row.id,
    productName: row.variant.product.name,
    variantLabel: row.variant.label,
    sku: row.variant.sku,
    /** Codes that find this item when scanned: the shop's own first, then the printed one. */
    codes: [row.barcode, row.variant.barcode, row.variant.sku].filter((code): code is string => !!code),
    unit: row.variant.unit,
    price: row.offerPrice ?? row.price,
    mrp: row.offerMrp ?? row.mrp,
    stock: row.stock,
    gstRateBps: row.variant.product.gstRateBps,
    hsnCode: row.variant.product.hsnCode,
    /** Perishable: stock in needs an expiry date. */
    tracksExpiry: row.variant.product.tracksExpiry,
    costPrice: row.costPrice,
    imageUrl: row.variant.product.images[0]?.url ?? null,
  }));
}

/** One scanned code: the shop's own barcode, the printed one, or a SKU. */
export async function posLookup(vendorId: string, branchId: string, code: string) {
  const catalog = await posCatalog(vendorId, branchId);
  const wanted = code.toLowerCase();
  const hit = catalog.find((row) => row.codes.some((value) => value.toLowerCase() === wanted));
  if (!hit) throw AppError.notFound("Item for this code");
  return hit;
}

/** Where a device series stands, so the counter can number bills while offline. */
export async function posSeries(vendorId: string, series: string) {
  const vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { slug: true, billPrefix: true } });
  const { fy, seq } = await lastBillSeq(prisma, vendorId, series);
  return { series, prefix: billPrefixOf(vendor), fy, lastSeq: seq };
}

/** Offline bills that sold more than the stock on hand, for the shop to reconcile. */
export async function listMismatches(vendorId: string, { open = true } = {}) {
  const rows = await prisma.stockMismatch.findMany({ where: { vendorId, ...(open ? { resolvedAt: null } : {}) }, orderBy: { createdAt: "desc" }, take: 100 });
  const [listings, sales] = await Promise.all([
    prisma.branchVariantStock.findMany({ where: { id: { in: rows.map((row) => row.listingId) } }, select: { id: true, stock: true, variant: { select: { label: true, unit: true, product: { select: { name: true } } } } } }),
    prisma.counterSale.findMany({ where: { id: { in: rows.map((row) => row.counterSaleId) } }, select: { id: true, number: true, createdAt: true } }),
  ]);
  const listingOf = new Map(listings.map((row) => [row.id, row]));
  const saleOf = new Map(sales.map((row) => [row.id, row]));
  return rows.map((row) => {
    const listing = listingOf.get(row.listingId);
    return {
      ...row,
      product: listing ? `${listing.variant.product.name}${listing.variant.label !== "Default" ? ` (${listing.variant.label})` : ""}` : "Item",
      unit: listing?.variant.unit ?? "PIECE",
      stockNow: listing?.stock ?? 0,
      bill: saleOf.get(row.counterSaleId) ?? null,
    };
  });
}

export async function resolveMismatch(vendorId: string, id: string, note: string | undefined, actor: AuditActor) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.stockMismatch.updateMany({ where: { id, vendorId, resolvedAt: null }, data: { resolvedAt: new Date(), resolvedById: actor.id, note } });
    if (count === 0) throw AppError.notFound("Open stock mismatch");
    await audit(tx, actor, { action: "stock.mismatch.resolve", entity: "stock_mismatch", entityId: id, vendorId, data: { note: note ?? null } });
    return { resolved: true };
  });
}

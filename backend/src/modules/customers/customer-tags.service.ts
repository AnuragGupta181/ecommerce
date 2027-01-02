import type { CustomerActivity, Prisma } from "../../generated/prisma/client.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { toE164 } from "../../shared/utils/phone.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { activityOf, TAG_RULES, vipThreshold, visitStats, type Purchase } from "./customer-tags.js";
import { payLaterBlock } from "./customer-risk.js";
import { memberPhones } from "../memberships/memberships.service.js";
import type { ShopCustomerQuery } from "./customers.schema.js";

/**
 * Customer tags (ADR 0006): one CustomerStat row per customer per shop, plus a "platform" row
 * across shops. Built from online orders and counter bills that carry a phone; a counter phone
 * that belongs to an account counts as that account.
 */

export const PLATFORM = "platform";
const DAY_MS = 24 * 60 * 60 * 1000;

type Filter = { userId: string; phone: string | null } | { userId: null; phone: string };

type Entry = { userId: string | null; phone: string | null; name: string | null; firstAt: Date; lastAt: Date; recent: Purchase[] };

function widen(entry: Entry | undefined, at: { min: Date; max: Date }, seed: Omit<Entry, "firstAt" | "lastAt" | "recent">): Entry {
  if (!entry) return { ...seed, firstAt: at.min, lastAt: at.max, recent: [] };
  if (at.min < entry.firstAt) entry.firstAt = at.min;
  if (at.max > entry.lastAt) entry.lastAt = at.max;
  entry.phone ??= seed.phone;
  entry.name ??= seed.name;
  return entry;
}

/** Each customer's purchase range and last-90-day purchases in one scope, optionally for one customer. */
async function collect(db: Db, vendorId: string | null, filter: Filter | null, now: Date) {
  const since = new Date(now.getTime() - TAG_RULES.vipWindowDays * DAY_MS);
  const shop = vendorId ? { vendorId } : {};
  const orderWhere: Prisma.OrderWhereInput = { ...shop, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] }, ...(filter ? { userId: filter.userId ?? "-" } : {}) };
  const saleWhere: Prisma.CounterSaleWhereInput = {
    ...shop,
    ...(filter
      ? { OR: [...(filter.userId ? [{ customerUserId: filter.userId }] : []), ...(filter.phone ? [{ customerUserId: null, customerPhone: filter.phone }] : [])] }
      : { OR: [{ customerUserId: { not: null } }, { customerPhone: { not: null } }] }),
  };

  const [orderRange, saleRange, orders, sales] = await Promise.all([
    db.order.groupBy({ by: ["userId"], where: orderWhere, _min: { createdAt: true }, _max: { createdAt: true } }),
    db.counterSale.groupBy({ by: ["customerUserId", "customerPhone"], where: saleWhere, _min: { createdAt: true }, _max: { createdAt: true } }),
    db.order.findMany({ where: { ...orderWhere, createdAt: { gt: since } }, select: { userId: true, createdAt: true, payable: true } }),
    db.counterSale.findMany({ where: { ...saleWhere, createdAt: { gt: since } }, select: { customerUserId: true, customerPhone: true, customerName: true, createdAt: true, total: true }, orderBy: { createdAt: "desc" } }),
  ]);

  // Bills from before the customer signed up carry only their phone.
  const loosePhones = [...new Set(saleRange.filter((row) => !row.customerUserId && row.customerPhone).map((row) => row.customerPhone!))];
  const userIds = [...new Set([...orderRange.map((row) => row.userId), ...saleRange.flatMap((row) => (row.customerUserId ? [row.customerUserId] : []))])];
  const users = await db.user.findMany({
    where: { OR: [{ id: { in: userIds } }, { phone: { in: loosePhones } }] },
    select: { id: true, name: true, phone: true, role: true },
  });
  const byPhone = new Map(users.filter((user) => user.phone).map((user) => [user.phone!, user]));
  const byId = new Map(users.map((user) => [user.id, user]));
  const keyOf = (userId: string | null, phone: string | null) => userId ?? (phone ? byPhone.get(phone)?.id ?? phone : null);
  const seedOf = (key: string) => {
    const user = byId.get(key);
    return { userId: user ? user.id : null, phone: user ? user.phone : key, name: user?.name ?? null };
  };

  const entries = new Map<string, Entry>();
  for (const row of orderRange) {
    if (!row._min.createdAt || !row._max.createdAt) continue;
    entries.set(row.userId, widen(entries.get(row.userId), { min: row._min.createdAt, max: row._max.createdAt }, seedOf(row.userId)));
  }
  for (const row of saleRange) {
    const key = keyOf(row.customerUserId, row.customerPhone);
    if (!key || !row._min.createdAt || !row._max.createdAt) continue;
    entries.set(key, widen(entries.get(key), { min: row._min.createdAt, max: row._max.createdAt }, seedOf(key)));
  }
  for (const order of orders) entries.get(order.userId)?.recent.push({ at: order.createdAt, amount: order.payable });
  for (const sale of sales) {
    const key = keyOf(sale.customerUserId, sale.customerPhone);
    const entry = key ? entries.get(key) : undefined;
    if (!entry) continue;
    entry.recent.push({ at: sale.createdAt, amount: sale.total });
    // Newest first, so a walk-in keeps the name the cashier typed last.
    entry.name ??= sale.customerName;
  }
  // Shop staff buying at their own counter are not customers.
  for (const [key, entry] of entries) if (entry.userId && byId.get(entry.userId)?.role !== "CUSTOMER") entries.delete(key);
  return entries;
}

function rowOf(scope: string, key: string, entry: Entry, now: Date) {
  const stats = visitStats(entry.recent, entry, now);
  return { scope, key, userId: entry.userId, phone: entry.phone, name: entry.name, ...stats, activity: activityOf(stats, now) };
}

/** Rebuilds one scope from scratch, VIPs included. Nightly. */
export async function rebuildScope(vendorId: string | null, now = new Date()) {
  const scope = vendorId ?? PLATFORM;
  const entries = await collect(prisma, vendorId, null, now);
  const rows = [...entries].map(([key, entry]) => rowOf(scope, key, entry, now));
  const threshold = vipThreshold(rows.map((row) => row.spend90));
  await prisma.$transaction([
    prisma.customerStat.deleteMany({ where: { scope } }),
    prisma.customerStat.createMany({ data: rows.map((row) => ({ ...row, vip: threshold !== null && row.spend90 >= threshold })) }),
  ]);
  return rows.length;
}

/** Every shop with sales, then the platform. */
export async function rebuildAllCustomerStats(now = new Date()) {
  const [orderShops, saleShops] = await Promise.all([
    prisma.order.findMany({ where: { vendorId: { not: null } }, distinct: ["vendorId"], select: { vendorId: true } }),
    prisma.counterSale.findMany({ distinct: ["vendorId"], select: { vendorId: true } }),
  ]);
  const vendorIds = new Set([...orderShops.flatMap((row) => (row.vendorId ? [row.vendorId] : [])), ...saleShops.map((row) => row.vendorId)]);
  let rows = 0;
  for (const vendorId of vendorIds) rows += await rebuildScope(vendorId, now);
  rows += await rebuildScope(null, now);
  return { shops: vendorIds.size, rows };
}

/**
 * After a sale: this customer's row at the shop and on the platform, so a new customer shows New
 * at once. VIP stays as the nightly rebuild set it, as it depends on everyone else's spend.
 */
export async function refreshCustomerStats(vendorId: string, customer: { userId?: string | null; phone?: string | null }, now = new Date()) {
  let filter: Filter | null = null;
  if (customer.userId) {
    const user = await prisma.user.findUnique({ where: { id: customer.userId }, select: { phone: true, role: true } });
    if (!user || user.role !== "CUSTOMER") return;
    filter = { userId: customer.userId, phone: user.phone };
  } else if (customer.phone) {
    const phone = toE164(customer.phone);
    const user = await prisma.user.findUnique({ where: { phone }, select: { id: true, role: true } });
    if (user && user.role !== "CUSTOMER") return;
    filter = user ? { userId: user.id, phone } : { userId: null, phone };
  }
  if (!filter) return;
  for (const scopeVendor of [vendorId, null]) {
    const scope = scopeVendor ?? PLATFORM;
    const entries = await collect(prisma, scopeVendor, filter, now);
    for (const [key, entry] of entries) {
      const row = rowOf(scope, key, entry, now);
      await prisma.customerStat.upsert({ where: { scope_key: { scope, key } }, create: row, update: row });
    }
    // The phone's old row merges into the account once the customer signs up.
    if (filter.userId && filter.phone) await prisma.customerStat.deleteMany({ where: { scope, key: filter.phone } });
  }
}

export type CustomerTags = { activity: CustomerActivity; vip: boolean; firstAt: Date; lastAt: Date; days30: number; spend90: number; visits90: number };

const TAG_FIELDS = { activity: true, vip: true, firstAt: true, lastAt: true, days30: true, spend90: true, visits90: true } as const;

/** A customer's tags in a scope (a shop, or the platform), or null if they never bought there. */
export async function tagsFor(db: Db, scope: string, key: string): Promise<CustomerTags | null> {
  return db.customerStat.findUnique({ where: { scope_key: { scope, key } }, select: TAG_FIELDS });
}

export async function tagsByUser(db: Db, scope: string, userIds: string[]) {
  const rows = await db.customerStat.findMany({ where: { scope, key: { in: userIds } }, select: { key: true, ...TAG_FIELDS } });
  return new Map(rows.map(({ key, ...tags }) => [key, tags]));
}

/** A shop's customers with their tags and pay-later state, most recent first. */
export async function listShopCustomers(vendorId: string, query: ShopCustomerQuery) {
  const and: Prisma.CustomerStatWhereInput[] = [{ scope: vendorId }];
  if (query.activity) and.push({ activity: query.activity });
  if (query.vip) and.push({ vip: true });
  if (query.q) and.push({ OR: [{ name: { contains: query.q, mode: "insensitive" } }, { phone: { contains: query.q } }] });
  const where: Prisma.CustomerStatWhereInput = { AND: and };
  const [rows, total, counts] = await Promise.all([
    prisma.customerStat.findMany({ where, orderBy: { lastAt: "desc" }, ...toSkipTake(query) }),
    prisma.customerStat.count({ where }),
    prisma.customerStat.groupBy({ by: ["activity"], where: { scope: vendorId }, _count: true }),
  ]);
  const userIds = rows.flatMap((row) => (row.userId ? [row.userId] : []));
  const [users, blocks, members] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, isDefaulter: true, codBlockedUntil: true } }),
    prisma.vendorCodBlock.findMany({ where: { vendorId, userId: { in: userIds } }, select: { userId: true } }),
    memberPhones(vendorId, rows.flatMap((row) => (row.phone ? [row.phone] : []))),
  ]);
  const userOf = new Map(users.map((user) => [user.id, user]));
  const blocked = new Set(blocks.map((block) => block.userId));
  return {
    items: rows.map(({ scope: _scope, key: _key, ...row }) => {
      const user = row.userId ? userOf.get(row.userId) : undefined;
      return {
        ...row,
        member: !!row.phone && members.has(row.phone),
        payLater: user ? payLaterBlock({ isDefaulter: user.isDefaulter, codBlockedUntil: user.codBlockedUntil, shopBlocked: blocked.has(user.id) }) : null,
      };
    }),
    meta: { ...pageMeta(query, total), counts: Object.fromEntries(counts.map((row) => [row.activity, row._count])) },
  };
}

import type { Prisma, ReturnStatus } from "../../generated/prisma/client.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { inBackground, notifyReturnClosed, notifyReturnOpened } from "../../integrations/notify/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import { randomDigits } from "../../shared/utils/crypto.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { applyListingStockChange } from "../branch-stock/branch-stock.service.js";
import { changeCoins } from "../coins/coins.service.js";
import { returnMembershipShare } from "../memberships/memberships.service.js";
import { moveOrderForReturn, reverseReferralReward } from "../orders/order-transitions.js";
import type { OrderScope } from "../orders/orders.types.js";
import { todayIST } from "../pricing/subscription.js";
import { fromDbDate } from "../subscriptions/subscription-dates.js";
import { ownerApproval } from "../vendors/owner-pin.service.js";
import { askUntil, COME_BY_MS, provenFreshUntil, refusal, type Rule } from "./return-policy.js";
import { lineShare, refundFor } from "./return-refund.js";
import type { AcceptReturnInput, CounterRequestInput, ReturnLines, ReturnListQuery, ReturnRequestInput } from "./returns.schema.js";

/**
 * Returns of online orders (ADR 0016): the customer asks, brings the goods to the shop within two
 * days, and the shop checks them, then replaces, refunds or rejects. The goods never go back on sale
 * by themselves, and every unit can be settled only once.
 */

const orderInclude = {
  items: { orderBy: { id: "asc" }, include: { batches: { select: { batch: { select: { expiryDate: true } } } } } },
  returns: { orderBy: { createdAt: "asc" }, include: { items: true } },
} satisfies Prisma.OrderInclude;

export type ReturnableOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;
type OrderLine = ReturnableOrder["items"][number];

/** Units in these returns are spoken for: waiting, settled, or refused for good. */
const TAKEN: readonly ReturnStatus[] = ["OPEN", "REPLACED", "REFUNDED", "REJECTED"];

const unitsIn = (order: Pick<ReturnableOrder, "returns">, itemId: string, statuses: readonly ReturnStatus[]) =>
  order.returns.filter((row) => statuses.includes(row.status)).flatMap((row) => row.items).filter((row) => row.orderItemId === itemId).reduce((sum, row) => sum + row.quantity, 0);

const refundedGoods = (order: Pick<ReturnableOrder, "returns">) => order.returns.filter((row) => row.status === "REFUNDED").reduce((sum, row) => sum + row.goodsAmount, 0);

const ruleOf = (item: Pick<OrderLine, "returnPolicy" | "returnHours">, store: Rule): Rule => ({ policy: item.returnPolicy ?? store.policy, hours: item.returnHours ?? store.hours });

async function storeRule(db: Db): Promise<Rule> {
  const row = await db.settings.findUnique({ where: { id: 1 }, select: { returnPolicy: true, returnHours: true } });
  return { policy: row?.returnPolicy ?? "REFUND", hours: row?.returnHours ?? 48 };
}

/** Per order line: its rule, until when it can be asked for, and how many units are still free. */
export async function returnInfo(orderId: string, now = new Date()) {
  const [order, store] = await Promise.all([prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude }), storeRule(prisma)]);
  return new Map(
    order.items.map((item) => {
      const rule = ruleOf(item, store);
      const until = order.deliveredAt ? askUntil(order.deliveredAt, rule.hours) : null;
      const left = item.quantity - unitsIn(order, item.id, TAKEN);
      return [item.id, { ...rule, until, quantityLeft: left, canReturn: order.status === "DELIVERED" && until !== null && now <= until && left > 0 }] as const;
    }),
  );
}

// ───────────────────────── asking ─────────────────────────

const nameOf = (item: { productName: string; variantLabel: string }) => `${item.productName}${item.variantLabel && item.variantLabel !== "Default" ? ` (${item.variantLabel})` : ""}`;

function checkRequest(order: ReturnableOrder, input: Omit<ReturnRequestInput, "photoUrl"> & { photoUrl?: string }, store: Rule, atCounter: boolean, now: Date) {
  if (order.status === "RETURN_REQUESTED") throw AppError.conflict("A return of this order is already waiting at the shop. Finish or cancel it first.");
  if (order.status !== "DELIVERED" || !order.deliveredAt) throw new AppError("INVALID_TRANSITION", "Only a delivered order can be returned");
  const deliveryDay = todayIST(order.deliveredAt);
  return input.items.map((line) => {
    const item = order.items.find((row) => row.id === line.orderItemId);
    if (!item) throw AppError.badRequest("An item is not in this order");
    const rule = ruleOf(item, store);
    const left = item.quantity - unitsIn(order, item.id, TAKEN);
    if (line.quantity > left) throw AppError.badRequest(left > 0 ? `${nameOf(item)}: only ${left} can still be returned` : `${nameOf(item)} was already returned or refused`);
    if (now > askUntil(order.deliveredAt!, rule.hours)) throw new AppError("INVALID_TRANSITION", `${nameOf(item)}: the time to return it is over`);
    const no = refusal(rule.policy, input.reason, input.wish);
    if (no) throw new AppError("INVALID_TRANSITION", `${nameOf(item)} ${no}`);
    // At the counter staff read the packet; online the records decide, unless a photo shows another date.
    if (input.reason === "EXPIRED" && !atCounter && !input.photoUrl) {
      const freshUntil = provenFreshUntil(item.batches.map(({ batch }) => (batch.expiryDate ? fromDbDate(batch.expiryDate) : null)), deliveryDay);
      if (freshUntil) throw AppError.conflict(`${nameOf(item)} had not expired: our record says ${freshUntil}. If the packet shows another date, add a photo of it.`, { recordedExpiry: freshUntil, needsPhoto: true });
    }
    return { item, quantity: line.quantity };
  });
}

/** What the units of an order line sold for, with their share of its GST. */
function lineAmounts(order: Pick<ReturnableOrder, "returns">, item: OrderLine, quantity: number) {
  return { amount: item.price * quantity, ...lineShare(item, unitsIn(order, item.id, ["REFUNDED"]), quantity) };
}

async function newCode(db: Db): Promise<string> {
  for (let tries = 0; tries < 8; tries += 1) {
    const code = randomDigits(6);
    if (!(await db.orderReturn.count({ where: { code } }))) return code;
  }
  throw AppError.serviceUnavailable("Could not create a return code. Try again.");
}

async function openReturn(where: Prisma.OrderWhereInput, input: Omit<ReturnRequestInput, "photoUrl"> & { photoUrl?: string }, actor: AuditActor, atCounter: boolean) {
  await lapseReturns({ order: where });
  const now = new Date();
  const opened = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where, include: orderInclude });
    if (!order) throw AppError.notFound("Order");
    const lines = checkRequest(order, input, await storeRule(tx), atCounter, now);
    const code = await newCode(tx);
    // Also the lock: of two requests at once, only one finds the order still delivered.
    await moveOrderForReturn(tx, order, "RETURN_REQUESTED", { actor, note: `Return ${code} requested`, data: { returnReason: input.note ?? input.reason } });
    const created = await tx.orderReturn.create({
      data: {
        code,
        orderId: order.id,
        vendorId: order.vendorId,
        branchId: order.branchId,
        reason: input.reason,
        wish: input.wish,
        note: input.note,
        photoUrl: input.photoUrl,
        atCounter,
        expiresAt: new Date(now.getTime() + COME_BY_MS),
        items: { create: lines.map(({ item, quantity }) => ({ orderItemId: item.id, quantity, ...lineAmounts(order, item, quantity) })) },
      },
    });
    if (atCounter) await audit(tx, actor, { action: "order_return.open", entity: "order_return", entityId: created.id, vendorId: order.vendorId, data: { orderNumber: order.orderNumber, reason: input.reason } });
    return created;
  });
  if (!atCounter) inBackground(() => notifyReturnOpened(opened.id));
  return opened;
}

export async function requestReturn(userId: string, orderId: string, input: ReturnRequestInput) {
  return openReturn({ id: orderId, userId }, input, { id: userId, role: "CUSTOMER" }, false);
}

/** Staff open a return for a customer standing at the counter; accepting or rejecting it is the next step. */
export async function requestAtCounter(vendorId: string, { orderId, ...input }: CounterRequestInput, actor: AuditActor) {
  const opened = await openReturn({ id: orderId, vendorId }, input, actor, true);
  return getReturn(opened.id, { vendorId });
}

export async function cancelReturn(userId: string, orderId: string) {
  const open = await prisma.orderReturn.findFirst({ where: { orderId, status: "OPEN", order: { userId } }, select: { id: true } });
  if (!open) throw AppError.notFound("Open return");
  await finishWithoutGoods(open.id, "CANCELLED", { id: userId, role: "CUSTOMER" }, "Return cancelled by the customer");
}

// ───────────────────────── closing ─────────────────────────

/** Claims an open return; the order goes back to delivered. False when someone else closed it first. */
async function finishWithoutGoods(id: string, status: "REJECTED" | "LAPSED" | "CANCELLED", actor: AuditActor | null, note: string, rejectReason?: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.orderReturn.updateMany({ where: { id, status: "OPEN" }, data: { status, closedAt: new Date(), closedById: actor?.id, closedByRole: actor?.role ?? "SYSTEM", rejectReason } });
    if (count === 0) return false;
    const row = await tx.orderReturn.findUniqueOrThrow({ where: { id }, include: { order: true } });
    await moveOrderForReturn(tx, row.order, "DELIVERED", { actor, note });
    if (status === "REJECTED") await audit(tx, actor, { action: "order_return.reject", entity: "order_return", entityId: id, vendorId: row.vendorId, data: { orderNumber: row.order.orderNumber, reason: rejectReason ?? "" } });
    return true;
  });
}

/** Closes requests whose customer did not come in time. Runs daily, and before anyone reads a return. */
export async function lapseReturns(where: Prisma.OrderReturnWhereInput = {}, now = new Date()) {
  const late = await prisma.orderReturn.findMany({ where: { ...where, status: "OPEN", expiresAt: { lt: now } }, select: { id: true } });
  let closed = 0;
  for (const { id } of late) {
    if (!(await finishWithoutGoods(id, "LAPSED", null, "The customer did not bring the goods in time"))) continue;
    closed += 1;
    inBackground(() => notifyReturnClosed(id));
  }
  return closed;
}

const returnInclude = {
  items: true,
  order: { include: orderInclude },
} satisfies Prisma.OrderReturnInclude;

async function loadOpen(db: Db, id: string, scope: OrderScope) {
  const row = await db.orderReturn.findFirst({ where: { id, ...(scope.vendorId ? { vendorId: scope.vendorId } : {}) }, include: returnInclude });
  if (!row) throw AppError.notFound("Return");
  if (row.status !== "OPEN") throw AppError.conflict("This return is already closed");
  if (row.expiresAt < new Date()) throw AppError.conflict("The customer's two days are over, so this return is closed");
  return row;
}

type OpenReturn = Awaited<ReturnType<typeof loadOpen>>;

/** The units actually handed in: what was asked for, or fewer. */
function handedIn(row: OpenReturn, lines?: ReturnLines) {
  const asked = new Map(row.items.map((item) => [item.orderItemId, item.quantity]));
  return (lines ?? row.items.map(({ orderItemId, quantity }) => ({ orderItemId, quantity }))).map(({ orderItemId, quantity }) => {
    const item = row.order.items.find((entry) => entry.id === orderItemId);
    if (!item || quantity > (asked.get(orderItemId) ?? 0)) throw AppError.badRequest("Accept only items and quantities in this return");
    return { item, quantity, ...lineAmounts(row.order, item, quantity) };
  });
}

const refundOf = (row: OpenReturn, lines: ReturnType<typeof handedIn>) => refundFor(row.order, refundedGoods(row.order), lines.reduce((sum, line) => sum + line.amount, 0));

/** The listing each line would be replaced from, or null when it cannot be (no stock, or not sold here any more). */
async function replacementStock(db: Db, row: OpenReturn, lines: { item: OrderLine; quantity: number }[]) {
  if (!row.order.branchId) return null;
  const listings = await db.branchVariantStock.findMany({ where: { branchId: row.order.branchId, variantId: { in: lines.map((line) => line.item.variantId) } }, select: { id: true, variantId: true, stock: true } });
  const byVariant = new Map(listings.map((listing) => [listing.variantId, listing]));
  const needed = new Map<string, number>();
  for (const line of lines) needed.set(line.item.variantId, (needed.get(line.item.variantId) ?? 0) + line.quantity);
  for (const [variantId, units] of needed) if ((byVariant.get(variantId)?.stock ?? 0) < units) return null;
  return byVariant;
}

const publicRefund = ({ refundAmount, membershipBack, coinsBack, deliveryFee, goodsAmount }: ReturnType<typeof refundFor>) => ({ refundAmount, membershipBack, coinsBack, deliveryFee, goodsAmount });

/** What the counter would pay for these units. */
export async function quoteRefund(id: string, lines: ReturnLines, scope: OrderScope) {
  const row = await loadOpen(prisma, id, scope);
  return publicRefund(refundOf(row, handedIn(row, lines)));
}

/** The goods were checked and are fine to take back: hand over new ones or pay the money back. */
export async function acceptReturn(id: string, input: AcceptReturnInput, actor: AuditActor, scope: OrderScope = {}) {
  await lapseReturns({ id });
  const before = await loadOpen(prisma, id, scope);
  const refunding = input.outcome === "REFUND";
  if (refunding && before.reason === "CHANGED_MIND" && before.items.some((line) => before.order.items.find((item) => item.id === line.orderItemId)?.returnPolicy === "REPLACE") && (await replacementStock(prisma, before, handedIn(before, input.items)))) {
    throw AppError.badRequest("This can only be exchanged. Money back is possible when no new item is in stock.");
  }
  const due = refundOf(before, handedIn(before, input.items)).refundAmount;
  if (refunding && due > 0 && !input.refundMode) throw AppError.badRequest("Choose Cash or Online");
  if (refunding && due > 0 && input.refundMode === "ONLINE" && !input.reference) throw AppError.badRequest("Enter the UPI reference of the refund");
  // An admin's own login is approval enough; in the shop a refund is the owner's call.
  const approval = refunding && actor.role === "VENDOR" && before.vendorId ? await ownerApproval(before.vendorId, actor, input.ownerPin, "A refund") : null;

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.orderReturn.updateMany({ where: { id, status: "OPEN" }, data: { status: refunding ? "REFUNDED" : "REPLACED", closedAt: new Date(), closedById: actor.id, closedByRole: actor.role } });
    if (count === 0) throw AppError.conflict("This return was closed by someone else; refresh and check it");
    const { order } = before;
    const lines = handedIn(before, input.items);
    // Units the customer kept leave the return, so they can be asked for again in time.
    await tx.orderReturnItem.deleteMany({ where: { returnId: id, orderItemId: { notIn: lines.map((line) => line.item.id) } } });
    for (const { item, ...line } of lines) await tx.orderReturnItem.update({ where: { returnId_orderItemId: { returnId: id, orderItemId: item.id } }, data: line });

    if (!refunding) {
      const listings = await replacementStock(tx, before, lines);
      if (!listings) throw new AppError("OUT_OF_STOCK", "No new item is in stock. Give the money back instead.");
      for (const { item, quantity } of lines) {
        await applyListingStockChange(tx, { listingId: listings.get(item.variantId)!.id, delta: -quantity, type: "OUT", reason: `Replacement for order ${order.orderNumber}`, orderId: order.id, actorId: actor.id });
      }
      await moveOrderForReturn(tx, order, "DELIVERED", { actor, note: `Return ${before.code}: replaced` });
    } else {
      const refund = refundOf(before, lines);
      const { membershipBefore, membershipAfter, coinsToReverse, ...saved } = refund;
      await tx.orderReturn.update({ where: { id }, data: { ...saved, refundMode: due > 0 ? input.refundMode : null, refundReference: input.refundMode === "ONLINE" ? input.reference : null } });
      await giveBackCoins(tx, order, refund.coinsBack, coinsToReverse);
      await returnMembershipShare(tx, order, membershipBefore, membershipAfter, actor.id);
      for (const { item, quantity } of lines) await tx.product.update({ where: { id: item.productId }, data: { soldCount: { decrement: quantity } } });
      const all = refundedGoods(order) + refund.goodsAmount >= order.itemsTotal;
      if (all) await reverseReferralReward(tx, order);
      await moveOrderForReturn(tx, order, all ? "RETURNED" : "DELIVERED", { actor, note: `Return ${before.code}: ${all ? "everything" : "part of the order"} refunded`, data: all ? { paymentStatus: "REFUNDED" } : {} });
    }
    await audit(tx, actor, {
      action: refunding ? "order_return.refund" : "order_return.replace",
      entity: "order_return",
      entityId: id,
      vendorId: before.vendorId,
      data: { orderNumber: order.orderNumber, code: before.code, amount: refunding ? due : 0, mode: refunding ? (input.refundMode ?? null) : null, reference: input.reference ?? null, approvedBy: approval?.approvedBy ?? null },
    });
  });
  inBackground(() => notifyReturnClosed(id));
  return getReturn(id, scope);
}

/** Redeemed coins come back; earned ones are taken back, but never below zero if already spent. */
async function giveBackCoins(db: Db, order: { id: string; userId: string; orderNumber: string }, back: number, reverse: number) {
  if (back > 0) await changeCoins(db, { userId: order.userId, amount: back, type: "REFUND", orderId: order.id, note: `Refund for ${order.orderNumber}` });
  if (reverse <= 0) return;
  const { coinBalance } = await db.user.findUniqueOrThrow({ where: { id: order.userId }, select: { coinBalance: true } });
  const amount = Math.min(reverse, coinBalance);
  if (amount > 0) await changeCoins(db, { userId: order.userId, amount: -amount, type: "REVERSE", orderId: order.id, note: `Reversed for goods returned from ${order.orderNumber}` });
}

/** Final: the customer keeps the goods, nobody pays, and these units cannot be asked for again. */
export async function rejectReturn(id: string, reason: string, actor: AuditActor, scope: OrderScope = {}) {
  await lapseReturns({ id });
  await loadOpen(prisma, id, scope);
  if (!(await finishWithoutGoods(id, "REJECTED", actor, `Return refused: ${reason}`, reason))) throw AppError.conflict("This return was closed by someone else; refresh and check it");
  inBackground(() => notifyReturnClosed(id));
  return getReturn(id, scope);
}

// ───────────────────────── reading ─────────────────────────

export async function getReturn(id: string, scope: OrderScope = {}) {
  await lapseReturns({ id });
  const row = await prisma.orderReturn.findFirst({
    where: { id, ...(scope.vendorId ? { vendorId: scope.vendorId } : {}) },
    include: { ...returnInclude, vendor: { select: { id: true, shopName: true } }, order: { include: { ...orderInclude, user: { select: { id: true, name: true, phone: true } } } } },
  });
  if (!row) throw AppError.notFound("Return");
  const { order, items, ...rest } = row;
  const open = row.status === "OPEN";
  const lines = open ? handedIn(row) : [];
  return {
    ...rest,
    order: { id: order.id, orderNumber: order.orderNumber, deliveredAt: order.deliveredAt, paymentMethod: order.paymentMethod, payable: order.payable, customer: order.user },
    items: items.map((line) => {
      const item = order.items.find((entry) => entry.id === line.orderItemId)!;
      return {
        ...line,
        productName: item.productName,
        variantLabel: item.variantLabel,
        imageUrl: item.imageUrl,
        price: item.price,
        returnPolicy: item.returnPolicy,
        /** Expiry dates of the batches sold, for staff to compare with the packet; null = not recorded. */
        expiryDates: item.batches.map(({ batch }) => (batch.expiryDate ? fromDbDate(batch.expiryDate) : null)),
      };
    }),
    /** Open returns: what the counter pays for everything asked for, and whether new items are in stock. */
    refund: open ? publicRefund(refundOf(row, lines)) : null,
    canReplace: open ? (await replacementStock(prisma, row, lines)) !== null : false,
  };
}

export async function listReturns(query: ReturnListQuery, scope: OrderScope = {}) {
  await lapseReturns(scope.vendorId ? { vendorId: scope.vendorId } : {});
  const where: Prisma.OrderReturnWhereInput = { vendorId: scope.vendorId ?? query.vendorId, status: query.status };
  const [items, total] = await Promise.all([
    prisma.orderReturn.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toSkipTake(query),
      select: {
        id: true, code: true, status: true, reason: true, wish: true, createdAt: true, expiresAt: true, closedAt: true, refundAmount: true, refundMode: true,
        vendor: { select: { id: true, shopName: true } },
        order: { select: { id: true, orderNumber: true, user: { select: { name: true, phone: true } } } },
        _count: { select: { items: true } },
      },
    }),
    prisma.orderReturn.count({ where }),
  ]);
  return { items: items.map(({ _count, ...row }) => ({ ...row, itemCount: _count.items })), meta: pageMeta(query, total) };
}

/** The counter's search: a return code, or the order's number or phone for a customer who did not ask first. */
export async function lookup(vendorId: string, q: string) {
  const digits = q.replace(/\D/g, "");
  const open = /^\d{6}$/.test(q) ? await prisma.orderReturn.findFirst({ where: { code: q, vendorId }, select: { id: true } }) : null;
  if (open) return { returnId: open.id, orders: [] };
  const byPhone = digits.length >= 10 && /^[\d\s+()-]+$/.test(q);
  const orders = await prisma.order.findMany({
    where: {
      vendorId,
      status: { in: ["DELIVERED", "RETURN_REQUESTED"] },
      ...(byPhone ? { user: { phone: { endsWith: digits.slice(-10) } } } : { orderNumber: { contains: q, mode: "insensitive" } }),
    },
    orderBy: { deliveredAt: "desc" },
    take: 10,
    select: {
      id: true, orderNumber: true, deliveredAt: true, status: true, payable: true,
      user: { select: { name: true, phone: true } },
      items: { select: { id: true, productName: true, variantLabel: true, imageUrl: true, price: true, quantity: true } },
      returns: { where: { status: "OPEN" }, select: { id: true } },
    },
  });
  return {
    returnId: null,
    orders: await Promise.all(
      orders.map(async ({ returns, items, ...order }) => {
        const info = await returnInfo(order.id);
        return { ...order, openReturnId: returns[0]?.id ?? null, items: items.map((item) => ({ ...item, returns: info.get(item.id)! })) };
      }),
    ),
  };
}

/** The returns of one order as its customer sees them. */
export async function customerReturns(orderId: string) {
  const rows = await prisma.orderReturn.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, code: true, status: true, reason: true, wish: true, note: true, photoUrl: true, createdAt: true, expiresAt: true, closedAt: true, rejectReason: true,
      refundMode: true, refundReference: true, refundAmount: true, membershipBack: true, coinsBack: true,
      items: { select: { orderItemId: true, quantity: true } },
    },
  });
  // The code is only useful, and only shown, while the customer still has to come.
  return rows.map((row) => ({ ...row, code: row.status === "OPEN" ? row.code : null }));
}

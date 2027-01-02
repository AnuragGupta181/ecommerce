import type { OrderStatus, Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { whatsappLink } from "../../shared/utils/phone.js";
import { prisma } from "../../infra/db/prisma.js";
import { inBackground, notifyRiderAssigned } from "../../integrations/notify/index.js";
import { emails, renderText, type ShippingAddress } from "../../integrations/notify/templates.js";
import { getSettings } from "../settings/settings.service.js";
import { ACTIVE_STATUSES, canTransitionFor, ORDER_TRANSITIONS, RIDER_ASSIGNABLE } from "./order-status.js";
import { riskSummary } from "../customers/customer-risk.service.js";
import { PLATFORM, tagsFor } from "../customers/customer-tags.service.js";
import { transitionOrder } from "./order-transitions.js";
import { SHOP_VISIBLE } from "./shop-visible.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import type { AdminOrderListQuery, RefundOrderInput } from "./orders.schema.js";
import type { Actor, OrderScope } from "./orders.types.js";

export async function listOrdersAdmin(query: AdminOrderListQuery, scope: OrderScope = {}) {
  const and: Prisma.OrderWhereInput[] = [];
  if (scope.vendorId) and.push({ vendorId: scope.vendorId }, SHOP_VISIBLE);
  if (query.vendorId) and.push({ vendorId: query.vendorId });
  if (query.branchId) and.push({ branchId: query.branchId });
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" as const };
    and.push({
      OR: [
        { orderNumber: contains },
        { user: { name: contains } },
        { user: { email: contains } },
        { user: { phone: contains } },
      ],
    });
  }
  if (query.status) and.push({ status: query.status });
  if (query.riderId) and.push({ riderId: query.riderId });
  if (query.from) and.push({ createdAt: { gte: query.from } });
  if (query.to) and.push({ createdAt: { lte: query.to } });

  const where: Prisma.OrderWhereInput = { AND: and };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toSkipTake(query),
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        payable: true,
        createdAt: true,
        user: { select: { id: true, name: true, phone: true } },
        rider: { select: { id: true, name: true } },
        vendor: { select: { id: true, shopName: true } },
        branch: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.order.count({ where }),
  ]);
  return {
    items: rows.map(({ _count, ...row }) => ({ ...row, itemCount: _count.items })),
    meta: pageMeta(query, total),
  };
}

export async function orderStatusCounts(scope: OrderScope = {}) {
  const groups = await prisma.order.groupBy({ by: ["status"], where: scope.vendorId ? { vendorId: scope.vendorId, ...SHOP_VISIBLE } : undefined, _count: true });
  return Object.fromEntries(groups.map((group) => [group.status, group._count])) as Partial<Record<OrderStatus, number>>;
}

export async function getOrderAdmin(id: string, scope: OrderScope = {}) {
  const [order, settings] = await Promise.all([
    prisma.order.findFirst({
      where: { id, ...(scope.vendorId ? { vendorId: scope.vendorId, ...SHOP_VISIBLE } : {}) },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        rider: true,
        vendor: { select: { id: true, shopName: true, phone: true, email: true } },
        branch: { select: { id: true, name: true, address: true, lat: true, lng: true } },
        items: true,
        history: { orderBy: { createdAt: "asc" } },
        notificationLogs: { orderBy: { createdAt: "desc" }, take: 50 },
      },
    }),
    getSettings(),
  ]);
  if (!order) throw AppError.notFound("Order");

  const address = order.shippingAddress as ShippingAddress;
  const awaitingUpi = order.paymentMethod === "UPI_TO_SHOP" && order.paymentStatus !== "PAID" && ACTIVE_STATUSES.includes(order.status);
  let whatsappLinks: { customer: string; rider: string; admin: string | null } | null = null;
  if (order.rider) {
    const notifyOrder = { ...order, shippingAddress: address };
    whatsappLinks = {
      customer: whatsappLink(address.phone, renderText(emails.orders.riderAssignedCustomer(notifyOrder, order.rider))),
      rider: whatsappLink(order.rider.whatsapp ?? order.rider.phone, renderText(emails.orders.riderAssignedRider(notifyOrder, order.rider))),
      admin: settings.adminWhatsapp
        ? whatsappLink(settings.adminWhatsapp, renderText(emails.orders.riderAssignedAdmin(notifyOrder, order.rider)))
        : null,
    };
  }

  return {
    ...order,
    shippingAddress: address,
    // A pickup is marked picked up from the counter with the customer's code, not from here.
    allowedTransitions: ORDER_TRANSITIONS[order.status].filter(
      (status) => status !== "RIDER_ASSIGNED" && !(status === "RETURNED" && order.status !== "RETURN_REQUESTED") && canTransitionFor(order.fulfilment, order.status, status) && !(order.fulfilment === "PICKUP" && status === "DELIVERED"),
    ),
    canAssignRider: order.fulfilment === "DELIVERY" && RIDER_ASSIGNABLE.includes(order.status) && !awaitingUpi,
    /** UPI-first delivery or pickup whose money the shop has not confirmed yet. */
    awaitingUpi,
    /** Admin only: give an online customer their money back without a return request. */
    canRefundOnline: !scope.vendorId && refundableOnline(order),
    canMarkRefused: order.status === "OUT_FOR_DELIVERY" || order.status === "READY_FOR_PICKUP",
    customerRisk: await riskSummary(prisma, order.userId, order.vendorId),
    /** Tags at this order's shop (the platform's for an order without one). */
    customerTags: await tagsFor(prisma, order.vendorId ?? PLATFORM, order.userId),
    pickupCode: undefined,
    whatsappLinks,
  };
}

/** 404 unless the order belongs to the scoped vendor. */
async function assertInScope(id: string, scope: OrderScope) {
  if (!scope.vendorId) return;
  const owned = await prisma.order.count({ where: { id, vendorId: scope.vendorId, ...SHOP_VISIBLE } });
  if (!owned) throw AppError.notFound("Order");
}

export async function updateOrderStatus(id: string, status: OrderStatus, note: string | undefined, actor: Actor, scope: OrderScope = {}, refused = false) {
  await assertInScope(id, scope);
  return transitionOrder(id, status, {
    actor,
    note,
    reason: status === "CANCELLED" || status === "RETURN_REJECTED" ? note : undefined,
    cancelCause: refused ? "REFUSED" : undefined,
  });
}

const refundableOnline = (order: { paymentMethod: string; paymentStatus: string; status: OrderStatus }) =>
  order.paymentMethod === "ONLINE" && order.paymentStatus === "PAID" && ["DELIVERED", "RETURN_REQUESTED", "RETURN_REJECTED"].includes(order.status);

/** A complaint the shop did not settle: the customer gets everything back, and the shop's next payout pays for it. */
export async function refundOnlineOrder(id: string, input: RefundOrderInput, actor: AuditActor) {
  const order = await prisma.order.findUnique({ where: { id }, select: { paymentMethod: true, paymentStatus: true, status: true, vendorId: true } });
  if (!order) throw AppError.notFound("Order");
  if (!refundableOnline(order)) throw AppError.badRequest("Only a delivered order that was paid online can be refunded here. Cancel an order that is not delivered yet.");
  await transitionOrder(id, "RETURNED", { actor: { id: actor.id, role: "ADMIN" }, reason: input.reason, adminRefund: { restock: input.restock } });
  await audit(prisma, actor, { action: "order.refund", entity: "order", entityId: id, vendorId: order.vendorId ?? undefined, data: input });
  return getOrderAdmin(id);
}

/** Assigns (or reassigns) a registered, active rider and notifies customer, rider and admin. */
export async function assignRider(orderId: string, riderId: string, note: string | undefined, actor: Actor, scope: OrderScope = {}) {
  await assertInScope(orderId, scope);
  await prisma.$transaction(async (tx) => {
    const [order, rider] = await Promise.all([
      tx.order.findUnique({ where: { id: orderId }, select: { status: true, riderId: true, vendorId: true, fulfilment: true, paymentMethod: true, paymentStatus: true } }),
      tx.rider.findUnique({ where: { id: riderId }, select: { name: true, phone: true, isActive: true, vendorId: true } }),
    ]);
    if (!order) throw AppError.notFound("Order");
    if (!rider) throw AppError.badRequest("Rider not found. Register the rider first.");
    // A shop's orders go out with that shop's own delivery partners.
    if (order.vendorId && rider.vendorId && rider.vendorId !== order.vendorId) throw AppError.badRequest("This delivery partner works for another shop");
    if (!rider.isActive) throw AppError.badRequest("This rider is inactive");
    if (order.fulfilment === "PICKUP") throw AppError.badRequest("This is a pickup order. Change it to delivery first.");
    if (order.paymentMethod === "UPI_TO_SHOP" && order.paymentStatus !== "PAID") throw AppError.badRequest("Confirm the customer's UPI payment before sending the order");
    if (!RIDER_ASSIGNABLE.includes(order.status)) {
      throw new AppError("INVALID_TRANSITION", `A rider cannot be assigned to a ${order.status} order`);
    }

    const advancesStatus = ["PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP"].includes(order.status);
    const nextStatus: OrderStatus = advancesStatus ? "RIDER_ASSIGNED" : order.status;
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data: { riderId, riderAssignedAt: new Date(), status: nextStatus },
    });
    if (count === 0) throw AppError.conflict("The order was updated by someone else; refresh and try again");

    const verb = order.riderId && order.riderId !== riderId ? "Reassigned" : "Assigned";
    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: nextStatus,
        note: `${verb} to ${rider.name} (${rider.phone})${note ? `: ${note}` : ""}`,
        actorId: actor.id,
        actorRole: actor.role,
      },
    });
  });

  inBackground(() => notifyRiderAssigned(orderId));
  return getOrderAdmin(orderId, scope);
}

export async function resendRiderNotifications(orderId: string, scope: OrderScope = {}) {
  await assertInScope(orderId, scope);
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { riderId: true } });
  if (!order) throw AppError.notFound("Order");
  if (!order.riderId) throw AppError.badRequest("Assign a rider first");
  await notifyRiderAssigned(orderId);
  return getOrderAdmin(orderId, scope);
}

export function updateAdminNote(orderId: string, adminNote: string) {
  return prisma.order.update({ where: { id: orderId }, data: { adminNote }, select: { id: true, adminNote: true } });
}

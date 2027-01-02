import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { prisma } from "../../infra/db/prisma.js";
import { logger } from "../../infra/logging/logger.js";
import { createInAppNotification, inBackground, sendCustomerNotice, sendNotice, sendWhatsAppText } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { formatINR } from "../../shared/utils/money.js";
import { deliveryDistanceKm } from "../geo/geo.js";
import { addressPoint } from "../geo/customer-point.js";
import { quoteDelivery, termsOf } from "../pricing/delivery.js";
import { loadShop } from "../cart/quote.js";
import { isInterState } from "../gst/gst-identity.js";
import { mayShip, otherStateError } from "../gst/gst.service.js";
import { pickupAction } from "./order-status.js";
import { transitionOrder } from "./order-transitions.js";
import { payLaterFor } from "../customers/customer-risk.service.js";
import type { Actor } from "./orders.types.js";

/**
 * Pickup orders: the customer collects at the shop. Payment is at the counter, or by UPI to the
 * shop first (the shop confirms it arrived, as there is no gateway). See docs/adr/0005-counter-pos.md.
 */

const WAITING: Prisma.OrderWhereInput = { fulfilment: "PICKUP", status: { in: ["PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP"] } };
const SYSTEM: Actor = { id: "system", role: "SYSTEM" };

async function customerPickup(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId, ...WAITING } });
  if (!order) throw AppError.notFound("Pickup order");
  return order;
}

/** Orders waiting on money sent to the shop's UPI: pickups, and deliveries paid before they leave. */
const AWAITING_UPI: Prisma.OrderWhereInput = {
  OR: [WAITING, { fulfilment: "DELIVERY", paymentMethod: "UPI_TO_SHOP", status: { in: ["PLACED", "CONFIRMED", "PACKED"] } }],
};

/** The customer says they paid the shop's UPI; the shop is told to check and confirm. */
export async function claimUpiPayment(userId: string, orderId: string, reference?: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId, ...AWAITING_UPI } });
  if (!order) throw AppError.notFound("Order");
  if (order.paymentStatus === "PAID") return order;
  const updated = await prisma.order.update({ where: { id: order.id }, data: { paymentClaimedAt: new Date(), paymentReference: reference ?? order.paymentReference, paymentMethod: "UPI_TO_SHOP" } });
  inBackground(async () => {
    const vendor = order.vendorId ? await prisma.vendor.findUnique({ where: { id: order.vendorId }, select: { email: true, shopName: true } }) : null;
    await sendNotice({
      recipientType: "VENDOR",
      to: vendor?.email,
      email: emails.orders.upiClaimedVendor(order.orderNumber, order.payable, reference),
      orderId: order.id,
    });
  });
  return updated;
}

/** The shop saw the money: the order is paid (a pickup, or a UPI-first delivery that can now go out). */
export async function confirmPickupPayment(orderId: string, vendorId: string, actor: Actor, reference?: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, vendorId, ...AWAITING_UPI } });
  if (!order) throw AppError.notFound("Order");
  if (order.paymentStatus === "PAID") return order;
  const paid = await prisma.$transaction(async (tx) => {
    const updated = await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "PAID", paymentReference: reference ?? order.paymentReference, pickupReminderAt: null } });
    await tx.orderStatusHistory.create({ data: { orderId: order.id, status: order.status, note: `Payment confirmed${reference ? ` (ref ${reference})` : ""}`, actorId: actor.id, actorRole: actor.role } });
    return updated;
  });
  inBackground(() =>
    sendCustomerNotice(order.userId, (customerName) =>
      emails.payments.paymentReceived({ orderNumber: order.orderNumber, amount: order.payable - order.membershipUsed, customerName, reference: paid.paymentReference }),
    ),
  );
  return paid;
}

/** Hand-over at the counter: the customer's code, and the money if they had not paid yet. */
export async function handOverPickup(orderId: string, vendorId: string, input: { code: string; reference?: string }, actor: Actor) {
  const order = await prisma.order.findFirst({ where: { id: orderId, vendorId, fulfilment: "PICKUP" } });
  if (!order) throw AppError.notFound("Pickup order");
  if (order.status !== "READY_FOR_PICKUP") throw new AppError("INVALID_TRANSITION", "Mark the order ready before handing it over");
  return transitionOrder(order.id, "DELIVERED", { actor, pickupCode: input.code, note: order.paymentStatus === "PAID" ? "Picked up" : `Picked up, paid at the counter${input.reference ? ` (ref ${input.reference})` : ""}`, payment: { reference: input.reference } });
}

/**
 * The customer cannot come: a rider takes it. A paid pickup goes at no extra charge; an unpaid
 * one becomes cash on delivery with the shop's normal fee for that distance.
 */
export async function deliverInstead(userId: string, orderId: string, addressId: string) {
  const order = await customerPickup(userId, orderId);
  const address = await prisma.address.findFirst({ where: { id: addressId, userId } });
  if (!address) throw AppError.badRequest("Select a delivery address");
  const point = addressPoint(address);
  if (!point || !order.branchId) throw AppError.badRequest("This address has no location; pick it on the map first");
  const branch = await loadShop(prisma, order.branchId);
  const distanceKm = await deliveryDistanceKm(branch, point);
  const quote = quoteDelivery(termsOf(branch), distanceKm);
  if (!quote.deliverable) throw new AppError("SHOP_UNAVAILABLE", "The shop does not deliver this far");
  const { state: shopState } = await prisma.branch.findUniqueOrThrow({ where: { id: order.branchId }, select: { state: true } });
  if (!mayShip(order.gstScheme ?? "REGULAR", shopState, address.state)) throw otherStateError(branch.vendor.shopName);
  const paid = order.paymentStatus === "PAID";
  // Someone who may not pay later keeps paying the shop's UPI first.
  const unpaidMethod = (await payLaterFor(prisma, userId, order.vendorId)) ? "UPI_TO_SHOP" : "COD";
  const goods = order.itemsTotal - order.couponDiscount;
  const fee = paid || (quote.freeAbove !== null && goods >= quote.freeAbove) ? 0 : quote.fee;

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: order.id, fulfilment: "PICKUP", status: order.status },
      data: {
        fulfilment: "DELIVERY",
        pickupCode: null,
        paymentMethod: paid ? order.paymentMethod : unpaidMethod,
        distanceKm,
        interState: isInterState(shopState, address.state),
        deliveryFee: order.deliveryFee + fee,
        payable: order.payable + fee,
        vendorEarning: order.vendorEarning + fee,
        shippingAddress: { name: address.name, phone: address.phone, line1: address.line1, line2: address.line2, landmark: address.landmark, city: address.city, state: address.state, pincode: address.pincode, type: address.type, lat: point.lat, lng: point.lng },
      },
    });
    if (count === 0) throw AppError.conflict("The order changed; refresh and try again");
    await tx.orderStatusHistory.create({ data: { orderId: order.id, status: order.status, note: fee ? `Changed to delivery, fee ${formatINR(fee)} ${unpaidMethod === "COD" ? "cash on delivery" : "with the UPI payment"}` : "Changed to delivery", actorId: userId, actorRole: "CUSTOMER" } });
    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });
}

/** Pickups the counter should see: waiting ones, oldest first, without the customer's code. */
export async function listPickups(vendorId: string, branchId?: string) {
  const rows = await prisma.order.findMany({
    where: { vendorId, ...WAITING, ...(branchId ? { branchId } : {}) },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      paymentMethod: true,
      paymentClaimedAt: true,
      paymentReference: true,
      payable: true,
      readyAt: true,
      pickupOverdueAt: true,
      createdAt: true,
      shippingAddress: true,
      items: { select: { productName: true, variantLabel: true, quantity: true, lineTotal: true } },
    },
  });
  return rows.map(({ shippingAddress, ...row }) => {
    const contact = shippingAddress as { name?: string; phone?: string };
    return { ...row, customerName: contact.name ?? null, customerPhone: contact.phone ?? null };
  });
}

async function remind(order: { id: string; orderNumber: string; userId: string; payable: number; paymentStatus: string; shippingAddress: Prisma.JsonValue }, shopName: string, cancelAfterMins: number) {
  const phone = (order.shippingAddress as { phone?: string }).phone;
  const text =
    order.paymentStatus === "PAID"
      ? `GroLo: your order ${order.orderNumber} is waiting at ${shopName}. Can't come? Open the order in the app and choose delivery.`
      : `GroLo: please collect order ${order.orderNumber} (${formatINR(order.payable)}) from ${shopName}. Unpaid pickups are cancelled ${Math.round(cancelAfterMins / 60)} hours after ordering.`;
  await sendWhatsAppText({ recipientType: "CUSTOMER", to: phone, template: "pickup_reminder", text, orderId: order.id });
  const message = text.replace(/^GroLo: /, "");
  await createInAppNotification(order.userId, "ORDER", "Your pickup is waiting", message, { orderId: order.id });
  await sendCustomerNotice(order.userId, () => emails.orders.pickupReminder(order.orderNumber, `${message.charAt(0).toUpperCase()}${message.slice(1)}`));
}

/**
 * Runs the pickup rules for every waiting pickup: reminders, cancelling unpaid ones that were
 * never collected, and flagging paid ones the shop should deliver. Safe to run often, from any
 * instance: each action is recorded on the order, so it never repeats.
 */
export async function sweepPickups(now = new Date(), scope: { vendorId?: string } = {}) {
  const orders = await prisma.order.findMany({
    where: { ...WAITING, ...(scope.vendorId ? { vendorId: scope.vendorId } : {}) },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      payable: true,
      paymentStatus: true,
      shippingAddress: true,
      createdAt: true,
      readyAt: true,
      pickupReminderAt: true,
      pickupOverdueAt: true,
      vendor: { select: { shopName: true, email: true, pickupUnpaidReminderMins: true, pickupUnpaidCancelMins: true, pickupPaidReminderHours: true, pickupPaidHoldHours: true } },
    },
  });
  const done = { reminded: 0, cancelled: 0, overdue: 0 };
  for (const order of orders) {
    if (!order.vendor) continue;
    const policy = {
      unpaidReminderMins: order.vendor.pickupUnpaidReminderMins,
      unpaidCancelMins: order.vendor.pickupUnpaidCancelMins,
      paidReminderHours: order.vendor.pickupPaidReminderHours,
      paidHoldHours: order.vendor.pickupPaidHoldHours,
    };
    const action = pickupAction({ paid: order.paymentStatus === "PAID", placedAt: order.createdAt, readyAt: order.readyAt, remindedAt: order.pickupReminderAt, overdueAt: order.pickupOverdueAt }, policy, now);
    try {
      if (action === "CANCEL") {
        await transitionOrder(order.id, "CANCELLED", { actor: SYSTEM, reason: "Not collected or paid in time", cancelCause: "NOT_COLLECTED" });
        done.cancelled += 1;
      } else if (action === "REMIND") {
        // Claim the reminder first, so two sweeps at once send one message.
        const { count } = await prisma.order.updateMany({ where: { id: order.id, pickupReminderAt: null }, data: { pickupReminderAt: now } });
        if (count === 1) {
          await remind(order, order.vendor.shopName, policy.unpaidCancelMins);
          done.reminded += 1;
        }
      } else if (action === "OVERDUE") {
        const { count } = await prisma.order.updateMany({ where: { id: order.id, pickupOverdueAt: null }, data: { pickupOverdueAt: now } });
        if (count === 1) {
          await sendNotice({
            recipientType: "VENDOR",
            to: order.vendor.email,
            email: emails.orders.pickupOverdueVendor(order.orderNumber),
            orderId: order.id,
          });
          done.overdue += 1;
        }
      }
    } catch (error) {
      logger.warn({ err: error, orderId: order.id, action }, "Pickup sweep step failed; the next sweep retries it");
    }
  }
  return done;
}

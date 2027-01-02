import type { OrderStatus, Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { inBackground, notifyOrderStatus } from "../../integrations/notify/index.js";
import { changeCoins } from "../coins/coins.service.js";
import { applyListingStockChange } from "../branch-stock/branch-stock.service.js";
import { applyStockChange } from "../inventory/inventory.service.js";
import { notifyCodBlocked, refreshCodBlock } from "../customers/customer-risk.service.js";
import { refreshCustomerStats } from "../customers/customer-tags.service.js";
import { returnMembershipForOrder } from "../memberships/memberships.service.js";
import { nextNumber } from "../documents/numbering.js";
import { bookOrderRefund, sendBookedRefunds } from "../payments/refunds.service.js";
import { canTransitionFor } from "./order-status.js";
import type { OrderWithItems, TransitionOptions } from "./orders.types.js";

/** Puts stock back where it came from: the selling shop, or the catalog for orders placed before shops. */
async function restock(db: Db, order: OrderWithItems, type: "CANCEL" | "RETURN", actorId: string) {
  const reason = `${type === "CANCEL" ? "Cancelled" : "Returned"} order ${order.orderNumber}`;
  const listings = order.branchId
    ? await db.branchVariantStock.findMany({
        where: { branchId: order.branchId, variantId: { in: order.items.map((item) => item.variantId) } },
        select: { id: true, variantId: true },
      })
    : [];
  const listingOf = new Map(listings.map((listing) => [listing.variantId, listing.id]));
  for (const item of order.items) {
    const listingId = listingOf.get(item.variantId);
    if (listingId) {
      await applyListingStockChange(db, { listingId, delta: item.quantity, type, reason, orderId: order.id, actorId });
    } else {
      await applyStockChange(db, { variantId: item.variantId, delta: item.quantity, type, reason, orderId: order.id, actorId });
    }
    await db.product.update({ where: { id: item.productId }, data: { soldCount: { decrement: item.quantity } } });
  }
}

async function refundRedeemedCoins(db: Db, order: OrderWithItems) {
  if (order.coinsUsed > 0) {
    await changeCoins(db, {
      userId: order.userId,
      amount: order.coinsUsed,
      type: "REFUND",
      orderId: order.id,
      note: `Refund for ${order.orderNumber}`,
    });
  }
}

async function releaseCoupon(db: Db, order: OrderWithItems) {
  if (!order.couponId) return;
  const { count } = await db.couponRedemption.deleteMany({ where: { orderId: order.id } });
  if (count > 0) await db.coupon.update({ where: { id: order.couponId }, data: { usedCount: { decrement: 1 } } });
}

async function reverseReferralReward(db: Db, order: OrderWithItems) {
  const referral = await db.referral.findFirst({
    where: { orderId: order.id, status: "COMPLETED" },
  });
  if (!referral) return;

  if (referral.referrerCoins > 0) {
    const referrer = await db.user.findUnique({
      where: { id: referral.referrerId },
      select: { coinBalance: true },
    });
    if (referrer) {
      const reversible = Math.min(referral.referrerCoins, referrer.coinBalance);
      if (reversible > 0) {
        await changeCoins(db, {
          userId: referral.referrerId,
          amount: -reversible,
          type: "REVERSE",
          orderId: order.id,
          note: `Referral reward reversed for order ${order.orderNumber}`,
        });
      }
    }
  }

  if (referral.refereeCoins > 0) {
    const referee = await db.user.findUnique({
      where: { id: referral.refereeId },
      select: { coinBalance: true },
    });
    if (referee) {
      const reversible = Math.min(referral.refereeCoins, referee.coinBalance);
      if (reversible > 0) {
        await changeCoins(db, {
          userId: referral.refereeId,
          amount: -reversible,
          type: "REVERSE",
          orderId: order.id,
          note: `Referral bonus reversed for order ${order.orderNumber}`,
        });
      }
    }
  }

  await db.referral.update({
    where: { id: referral.id },
    data: { status: "REVERSED", reversedAt: new Date() },
  });
}

// NOT FINAL: the return rules changed on 2027-01-02 (ADR 0016). Recheck this and the RETURNED case below:
// docs/RAZORPAY.md, "Code to correct".
/**
 * What a refunded online order costs the shop (owner's decision, ADR 0013): Razorpay keeps its fee on
 * a refund, and a shop already paid for the order gives that money back. Both come off its next payout.
 */
async function chargeShop(db: Db, order: OrderWithItems, returned: boolean) {
  const { vendorId, id: orderId } = order;
  if (order.paymentMethod !== "ONLINE" || order.paymentStatus !== "PAID" || !vendorId) return;
  const charges = [
    { type: "GATEWAY_FEE" as const, amount: order.gatewayFee },
    { type: "SETTLED_ORDER_REFUND" as const, amount: returned && order.payoutId ? order.vendorEarning - order.membershipUsed : 0 },
  ];
  await db.vendorCharge.createMany({ data: charges.filter((charge) => charge.amount !== 0).map((charge) => ({ ...charge, vendorId, orderId })) });
}

/** Side effects that must commit together with the status change. */
async function applySideEffects(db: Db, order: OrderWithItems, to: OrderStatus, { actor, reason, cancelCause, adminRefund }: TransitionOptions) {
  const data: Prisma.OrderUpdateManyMutationInput = {};

  switch (to) {
    case "CANCELLED":
      await restock(db, order, "CANCEL", actor.id);
      await refundRedeemedCoins(db, order);
      await returnMembershipForOrder(db, order, actor.id);
      await releaseCoupon(db, order);
      await reverseReferralReward(db, order);
      data.cancelledAt = new Date();
      data.cancelReason = reason ?? null;
      // Giving up before paying harmed no shop, so it never counts against the customer.
      data.cancelCause = order.status === "AWAITING_PAYMENT" ? "UNPAID" : (cancelCause ?? (actor.role === "CUSTOMER" ? "CUSTOMER" : "SHOP"));
      await bookOrderRefund(db, order.id, reason ?? "Order cancelled");
      // A customer's change of mind before delivery is the company's cost, not the shop's.
      if (actor.role === "VENDOR" && data.cancelCause === "SHOP") await chargeShop(db, order, false);
      break;

    case "DELIVERED": {
      data.deliveredAt = new Date();
      data.paymentStatus = "PAID";
      if (order.coinsToEarn > 0) {
        await changeCoins(db, {
          userId: order.userId,
          amount: order.coinsToEarn,
          type: "EARN",
          orderId: order.id,
          note: `Earned on ${order.orderNumber}`,
        });
        data.coinsEarned = order.coinsToEarn;
      }

      // Referral reward trigger: strictly on referee's first DELIVERED order
      const priorDelivered = await db.order.count({
        where: { userId: order.userId, status: "DELIVERED", id: { not: order.id } },
      });
      if (priorDelivered === 0) {
        const referral = await db.referral.findUnique({
          where: { refereeId: order.userId },
        });
        if (referral && referral.status === "PENDING") {
          if (referral.referrerCoins > 0) {
            await changeCoins(db, {
              userId: referral.referrerId,
              amount: referral.referrerCoins,
              type: "BONUS",
              orderId: order.id,
              note: `Referral reward for referring customer`,
            });
          }
          if (referral.refereeCoins > 0) {
            await changeCoins(db, {
              userId: referral.refereeId,
              amount: referral.refereeCoins,
              type: "BONUS",
              orderId: order.id,
              note: `Welcome referral bonus on first order`,
            });
          }
          await db.referral.update({
            where: { id: referral.id },
            data: {
              status: "COMPLETED",
              orderId: order.id,
              completedAt: new Date(),
            },
          });
        }
      }
      break;
    }

    case "RETURN_REQUESTED":
      data.returnReason = reason ?? null;
      break;

    case "RETURNED": {
      if (adminRefund?.restock !== false) await restock(db, order, "RETURN", actor.id);
      await refundRedeemedCoins(db, order);
      await returnMembershipForOrder(db, order, actor.id);
      if (order.coinsEarned > 0) {
        // Reverse earned coins, but never push the balance negative if they were already spent.
        const { coinBalance } = await db.user.findUniqueOrThrow({ where: { id: order.userId }, select: { coinBalance: true } });
        const reversible = Math.min(order.coinsEarned, coinBalance);
        if (reversible > 0) {
          await changeCoins(db, {
            userId: order.userId,
            amount: -reversible,
            type: "REVERSE",
            orderId: order.id,
            note: `Reversed for returned ${order.orderNumber}`,
          });
        }
      }
      await reverseReferralReward(db, order);
      await bookOrderRefund(db, order.id, reason ?? "Order returned");
      await chargeShop(db, order, true);
      // An online payment turns REFUNDED once Razorpay accepts the refund.
      if (order.paymentMethod !== "ONLINE" && order.paymentStatus === "PAID") data.paymentStatus = "REFUNDED";
      break;
    }

    case "RETURN_REJECTED":
      break;

    default:
      break;
  }
  return data;
}

/**
 * The money for an online order arrived: the order is placed and the shop sees it from now on.
 * False when the order was cancelled first; the caller then refunds. Runs in the payment's transaction.
 */
export async function placePaidOrder(db: Db, orderId: string, payment: { reference: string; gatewayFee: number }) {
  const { count } = await db.order.updateMany({
    where: { id: orderId, status: "AWAITING_PAYMENT" },
    data: { status: "PLACED", paymentStatus: "PAID", paymentReference: payment.reference, gatewayFee: payment.gatewayFee, paymentDueAt: null },
  });
  if (count === 0) return false;
  // Numbered only now, so an order nobody paid for leaves no gap in the invoices.
  await db.order.update({ where: { id: orderId }, data: { invoiceNumber: await nextNumber(db, "INV") } });
  await db.orderStatusHistory.create({ data: { orderId, status: "PLACED", note: "Paid online", actorId: "system", actorRole: "SYSTEM" } });
  return true;
}

/**
 * Moves an order to a new status inside one transaction (status, side effects, history),
 * then notifies the customer in the background.
 */
export async function transitionOrder(orderId: string, to: OrderStatus, { actor, note, reason, pickupCode, payment, cancelCause, adminRefund }: TransitionOptions) {
  let codBlocked = false;
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw AppError.notFound("Order");
    if (!canTransitionFor(order.fulfilment, order.status, to)) {
      throw new AppError("INVALID_TRANSITION", `Cannot move a ${order.fulfilment.toLowerCase()} order from ${order.status} to ${to}`);
    }
    if (to === "RETURNED" && order.status !== "RETURN_REQUESTED" && !adminRefund) throw new AppError("INVALID_TRANSITION", "The customer has not asked for a return");
    // Handing over a pickup needs the code the customer shows; the system sweep never delivers.
    if (order.fulfilment === "PICKUP" && to === "DELIVERED" && pickupCode !== order.pickupCode) {
      throw AppError.badRequest("Enter the customer's pickup code to hand over the order");
    }
    if (to === "RIDER_ASSIGNED") throw AppError.badRequest("Use the assign-rider action to assign a rider");
    if (to === "OUT_FOR_DELIVERY" && !order.riderId) throw AppError.badRequest("Assign a rider before dispatch");
    // A refusal counts against the customer, so it only fits once the goods were in front of them.
    if (cancelCause === "REFUSED" && (to !== "CANCELLED" || !["OUT_FOR_DELIVERY", "READY_FOR_PICKUP"].includes(order.status))) {
      throw AppError.badRequest("Only an order out for delivery or waiting at the counter can be refused");
    }

    const data = await applySideEffects(tx, order, to, { actor, reason, cancelCause, adminRefund });
    if (to === "READY_FOR_PICKUP") {
      data.readyAt = new Date();
      data.pickupReminderAt = null;
    }
    if (payment) data.paymentReference = payment.reference ?? order.paymentReference;

    // Conditional update guards against two admins changing the same order concurrently.
    const { count } = await tx.order.updateMany({
      // payoutId too: a payout made meanwhile changes what the shop owes for a return.
      where: { id: orderId, status: order.status, payoutId: order.payoutId },
      data: { ...data, status: to },
    });
    if (count === 0) throw AppError.conflict("The order was updated by someone else; refresh and try again");

    await tx.orderStatusHistory.create({
      data: { orderId, status: to, note: note ?? reason, actorId: actor.id, actorRole: actor.role },
    });
    if (to === "CANCELLED" && data.cancelCause !== "SHOP" && data.cancelCause !== "UNPAID") codBlocked = await refreshCodBlock(tx, order.userId);
    return tx.order.findUniqueOrThrow({ where: { id: orderId } });
  });

  inBackground(() => notifyOrderStatus(orderId, to, reason, actor.role === "VENDOR"));
  if (codBlocked) notifyCodBlocked(updated.userId);
  if (updated.paymentMethod === "ONLINE" && (to === "CANCELLED" || to === "RETURNED")) inBackground(() => sendBookedRefunds({ orderId }));
  // A cancelled order is no longer a purchase.
  if (to === "CANCELLED" && updated.vendorId) {
    const vendorId = updated.vendorId;
    inBackground(() => refreshCustomerStats(vendorId, { userId: updated.userId }));
  }
  return updated;
}

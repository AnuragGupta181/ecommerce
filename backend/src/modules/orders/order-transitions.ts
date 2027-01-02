import type { CancelCause, Fulfilment, OrderStatus, Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { inBackground, notifyOrderStatus } from "../../integrations/notify/index.js";
import { changeCoins } from "../coins/coins.service.js";
import { applyListingStockChange } from "../branch-stock/branch-stock.service.js";
import { applyStockChange } from "../inventory/inventory.service.js";
import { notifyCodBlocked, refreshCodBlock } from "../customers/customer-risk.service.js";
import { refreshCustomerStats } from "../customers/customer-tags.service.js";
import { returnMembershipForOrder } from "../memberships/memberships.service.js";
import { canTransitionFor } from "./order-status.js";
import type { Actor, OrderWithItems, TransitionOptions } from "./orders.types.js";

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

export async function reverseReferralReward(db: Db, order: { id: string; orderNumber: string }) {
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

/** Side effects that must commit together with the status change. */
async function applySideEffects(db: Db, order: OrderWithItems, to: OrderStatus, actor: Actor, reason?: string, cancelCause?: CancelCause) {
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
      data.cancelCause = cancelCause ?? (actor.role === "CUSTOMER" ? "CUSTOMER" : "SHOP");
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
      await restock(db, order, "RETURN", actor.id);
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
      data.paymentStatus = order.paymentStatus === "PAID" ? "REFUNDED" : order.paymentStatus;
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
 * The status side of a return at the counter (ADR 0016). The returns service moves the money, coins and
 * stock in the same transaction; going back to DELIVERED never repeats the effects of a delivery.
 */
export async function moveOrderForReturn(
  db: Db,
  order: { id: string; status: OrderStatus; fulfilment: Fulfilment },
  to: "RETURN_REQUESTED" | "DELIVERED" | "RETURNED",
  { actor, note, data = {} }: { actor: { id: string; role: string } | null; note: string; data?: Prisma.OrderUpdateManyMutationInput },
) {
  if (!canTransitionFor(order.fulfilment, order.status, to)) throw new AppError("INVALID_TRANSITION", `Cannot move an order from ${order.status} to ${to}`);
  const { count } = await db.order.updateMany({ where: { id: order.id, status: order.status }, data: { ...data, status: to } });
  if (count === 0) throw AppError.conflict("The order was updated by someone else; refresh and try again");
  await db.orderStatusHistory.create({ data: { orderId: order.id, status: to, note, actorId: actor?.id, actorRole: actor?.role ?? "SYSTEM" } });
}

/**
 * Moves an order to a new status inside one transaction (status, side effects, history),
 * then notifies the customer in the background.
 */
export async function transitionOrder(orderId: string, to: OrderStatus, { actor, note, reason, pickupCode, payment, cancelCause }: TransitionOptions) {
  let codBlocked = false;
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw AppError.notFound("Order");
    if (!canTransitionFor(order.fulfilment, order.status, to)) {
      throw new AppError("INVALID_TRANSITION", `Cannot move a ${order.fulfilment.toLowerCase()} order from ${order.status} to ${to}`);
    }
    // Returns are settled by item at the counter. Only a request from before that (no return saved) is closed here.
    if (to === "RETURN_REQUESTED" || (order.status === "RETURN_REQUESTED" && (to === "DELIVERED" || (await tx.orderReturn.count({ where: { orderId } })) > 0))) {
      throw new AppError("INVALID_TRANSITION", "Open the return to accept or reject it");
    }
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

    const data = await applySideEffects(tx, order, to, actor, reason, cancelCause);
    if (to === "READY_FOR_PICKUP") {
      data.readyAt = new Date();
      data.pickupReminderAt = null;
    }
    if (payment) data.paymentReference = payment.reference ?? order.paymentReference;

    // Conditional update guards against two admins changing the same order concurrently.
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data: { ...data, status: to },
    });
    if (count === 0) throw AppError.conflict("The order was updated by someone else; refresh and try again");

    await tx.orderStatusHistory.create({
      data: { orderId, status: to, note: note ?? reason, actorId: actor.id, actorRole: actor.role },
    });
    if (to === "CANCELLED" && data.cancelCause !== "SHOP") codBlocked = await refreshCodBlock(tx, order.userId);
    return tx.order.findUniqueOrThrow({ where: { id: orderId } });
  });

  inBackground(() => notifyOrderStatus(orderId, to, reason, actor.role === "VENDOR"));
  if (codBlocked) notifyCodBlocked(updated.userId);
  // A cancelled order is no longer a purchase.
  if (to === "CANCELLED" && updated.vendorId) {
    const vendorId = updated.vendorId;
    inBackground(() => refreshCustomerStats(vendorId, { userId: updated.userId }));
  }
  return updated;
}

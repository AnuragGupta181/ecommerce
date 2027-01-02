import type { OrderStatus, Prisma } from "../../generated/prisma/client.js";
import { randomDigits, sha256 } from "../../shared/utils/crypto.js";
import { AppError } from "../../shared/errors/app-error.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { inBackground, notifyOrderPlaced } from "../../integrations/notify/index.js";
import { nextNumber } from "../documents/numbering.js";
import { applyListingStockChange, lockListings } from "../branch-stock/branch-stock.service.js";
import type { StockChangeResult } from "../branch-stock/branch-stock.types.js";
import { batchCostTotal, unitCost } from "../branch-stock/fefo.js";
import { billLines } from "../pricing/pricing.js";
import { buildQuote, loadLines, loadShop } from "../cart/quote.js";
import { addressPoint, customerPoint } from "../geo/customer-point.js";
import type { Point } from "../geo/geo.types.js";
import { defaultListing } from "../listings/offers.service.js";
import { gatewayConfigured } from "../../integrations/payments/payment-gateway.js";
import { sweepPayments } from "../payments/payments.service.js";
import { notifyLowStock, onOrderPlaced } from "./order-events.js";
import { changeCoins } from "../coins/coins.service.js";
import { getSettings } from "../settings/settings.service.js";
import { canCustomerCancel, canRequestReturn, ONLINE_PAYMENT_MINUTES, PICKUP_TIMELINE_STEPS, TIMELINE_STEPS } from "./order-status.js";
import { transitionOrder } from "./order-transitions.js";
import { assertPaymentAllowed, payLaterFor } from "../customers/customer-risk.service.js";
import { membershipForOrder, spendMembershipOnOrder } from "../memberships/memberships.service.js";
import type { CustomerOrderListQuery, PlaceOrderInput, QuoteInput } from "./orders.schema.js";
import type { Checkout } from "./orders.types.js";

function generateOrderNumber(now = new Date()): string {
  const yymmdd = now.toISOString().slice(2, 10).replace(/-/g, "");
  // GL = GroLo. Orders placed before the rebrand keep their HT numbers (printed on bills).
  return `GL${yymmdd}${randomDigits(5)}`;
}

/** Lines to buy and the shop selling them: the cart's shop, or the chosen/best shop for "buy now". */
async function checkoutLines(db: Db, userId: string, input: QuoteInput, point: Point | null): Promise<Checkout> {
  if (input.items) {
    let branchId = input.branchId;
    if (!branchId) {
      const offer = await defaultListing(db, input.items[0]!.variantId, point);
      if (!offer) throw new AppError("OUT_OF_STOCK", "No shop near you has this right now");
      branchId = offer.shop.branchId;
    }
    return { branchId, lines: input.items, fromCart: false };
  }
  const cart = await db.cartItem.findMany({ where: { userId }, select: { id: true, variantId: true, quantity: true, branchId: true } });
  const branchId = cart.find((item) => item.branchId)?.branchId;
  if (!branchId) throw AppError.badRequest("Your cart is empty");
  return {
    branchId,
    lines: cart.map((item) => ({ variantId: item.variantId, quantity: item.quantity, cartItemId: item.id })),
    fromCart: true,
  };
}

/** The selected address's point, else the browsing point / default address. */
async function destinationFor(db: Db, userId: string, addressId: string | undefined, browsing: Point | null) {
  if (addressId) {
    const address = await db.address.findFirst({ where: { id: addressId, userId }, select: { lat: true, lng: true } });
    const point = address ? addressPoint(address) : null;
    if (point) return point;
  }
  return customerPoint(db, userId, browsing);
}

/** Checkout preview: same numbers the order will be placed with. */
export async function quote(userId: string, input: QuoteInput, browsing: Point | null) {
  const point = await destinationFor(prisma, userId, input.addressId, browsing);
  const { branchId, lines: requested } = await checkoutLines(prisma, userId, input, point);
  const [branch, lines] = await Promise.all([loadShop(prisma, branchId), loadLines(prisma, branchId, requested)]);
  const { summary, shop, deliverable } = await buildQuote(prisma, userId, branch, point, lines, input);
  // The app offers only the methods this customer may use here; placing the order checks again.
  const [payLater, membership, vendor] = await Promise.all([
    payLaterFor(prisma, userId, shop.vendorId),
    membershipForOrder(prisma, userId, shop.vendorId, summary.payable, input.useMembership),
    prisma.vendor.findUniqueOrThrow({ where: { id: shop.vendorId }, select: { counterUpi: true, payoutUpi: true } }),
  ]);
  // Same rule placeOrder enforces: UPI_TO_SHOP needs a UPI ID to pay to.
  const upiToShop = Boolean(vendor.counterUpi ?? vendor.payoutUpi);
  return { shop, items: lines, summary, deliverable, payLater, membership, upiToShop };
}

type OrderReceipt = { id: string; orderNumber: string; payable: number; coinsToEarn: number; status: OrderStatus };

const receipt = ({ id, orderNumber, payable, coinsToEarn, status }: OrderReceipt): OrderReceipt => ({ id, orderNumber, payable, coinsToEarn, status });

/** The order an earlier request with this key created, or null. A different body under the same key is a client bug. */
async function replayOrder(userId: string, idempotencyKey: string, requestHash: string) {
  const previous = await prisma.order.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey } } });
  if (!previous) return null;
  if (previous.requestHash !== requestHash) {
    throw new AppError("IDEMPOTENCY_KEY_REUSED", "This checkout key was already used for a different order");
  }
  return receipt(previous);
}

/**
 * Places an order. With an idempotency key, a retry (double tap, network timeout) returns the
 * first order instead of creating another; the unique index on (userId, idempotencyKey) makes
 * that hold even for two requests in flight at once.
 */
export async function placeOrder(userId: string, input: PlaceOrderInput, browsing: Point | null, idempotencyKey?: string) {
  const requestHash = sha256(JSON.stringify(input));
  if (idempotencyKey) {
    const previous = await replayOrder(userId, idempotencyKey, requestHash);
    if (previous) return previous;
  }

  const pickup = input.fulfilment === "PICKUP";
  const [settings, address, customer] = await Promise.all([
    getSettings(),
    input.addressId ? prisma.address.findFirst({ where: { id: input.addressId, userId } }) : Promise.resolve(null),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, phone: true } }),
  ]);
  if (!pickup && !address) throw AppError.badRequest("Select a delivery address");
  if (input.paymentMethod === "COD" && !settings.codEnabled) throw AppError.badRequest("Cash on Delivery is unavailable");
  if (input.paymentMethod === "UPI_ON_DELIVERY" && !settings.upiOnDeliveryEnabled) {
    throw AppError.badRequest("UPI on Delivery is unavailable");
  }
  const online = input.paymentMethod === "ONLINE";
  if (online && !(settings.onlinePaymentEnabled && gatewayConfigured)) throw AppError.badRequest("Online payment is unavailable");
  const point = (address && addressPoint(address)) ?? (await customerPoint(prisma, userId, browsing));

  const lowStock: StockChangeResult[] = [];
  let order;
  try {
    order = await prisma.$transaction(async (tx) => {
      const { branchId, lines: requested, fromCart } = await checkoutLines(tx, userId, input, point);
      if (requested.length === 0) throw AppError.badRequest("Your cart is empty");
      // Lock before pricing, so the batches priced below are the ones the sale takes.
      const toLock = await tx.branchVariantStock.findMany({ where: { branchId, variantId: { in: requested.map((line) => line.variantId) } }, select: { id: true } });
      await lockListings(tx, toLock.map((row) => row.id));

      const branch = await loadShop(tx, branchId);
      const lines = await loadLines(tx, branchId, requested);
      const unavailable = lines.find((line) => !line.available);
      if (unavailable || lines.length !== requested.length) {
        throw new AppError("OUT_OF_STOCK", unavailable ? `${unavailable.product.name}: ${unavailable.unavailableReason}` : "Some items are no longer available");
      }

      const { summary, coupon, shop, distanceKm, deliverable } = await buildQuote(tx, userId, branch, point, lines, input, true);
      if (!shop.isOpen) throw new AppError("SHOP_UNAVAILABLE", `${shop.vendorName} is closed right now${shop.statusMessage ? ` (${shop.statusMessage})` : ""}`);
      if (!deliverable) throw new AppError("SHOP_UNAVAILABLE", `${shop.vendorName} does not deliver this far. Choose a nearer shop.`);
      // Stock, offers or fees moved since the customer saw the total; never charge a number they did not see.
      if (input.expectedPayable !== undefined && input.expectedPayable !== summary.payable) {
        throw new AppError("PRICE_CHANGED", "Prices changed since you opened checkout. Check the new total and place the order again.", { payable: summary.payable });
      }

      const vendor = await tx.vendor.findUniqueOrThrow({ where: { id: shop.vendorId }, select: { commissionBps: true, pickupEnabled: true, address: true, counterUpi: true, payoutUpi: true } });
      if (pickup && !vendor.pickupEnabled) throw new AppError("SHOP_UNAVAILABLE", `${shop.vendorName} does not take pickup orders`);
      // A membership is a payment, so it leaves `payable` alone and only shrinks what is still due.
      const member = input.useMembership ? await membershipForOrder(tx, userId, shop.vendorId, summary.payable, true) : null;
      const membershipUsed = member?.used ?? 0;
      const toPay = summary.payable - membershipUsed;
      if (toPay > 0) await assertPaymentAllowed(tx, userId, shop.vendorId, input.paymentMethod);
      if (toPay > 0 && input.paymentMethod === "UPI_TO_SHOP" && !(vendor.counterUpi ?? vendor.payoutUpi)) {
        throw new AppError("SHOP_UNAVAILABLE", `${shop.vendorName} has no UPI ID set up yet. Choose another way to pay.`);
      }
      // Razorpay takes no payment below one rupee.
      if (online && toPay > 0 && toPay < 100) throw AppError.badRequest("This amount is too small to pay online. Choose another way to pay.");
      const awaitingPayment = online && toPay > 0;
      const commissionAmount = Math.round((summary.itemsTotal * vendor.commissionBps) / 10_000);

      const created = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          status: awaitingPayment ? "AWAITING_PAYMENT" : "PLACED",
          onlineReturn: shop.returns.online,
          replaceAtShop: shop.returns.replaceAtShop,
          refundAtShop: shop.returns.refundAtShop,
          paymentDueAt: awaitingPayment ? new Date(Date.now() + ONLINE_PAYMENT_MINUTES * 60_000) : null,
          invoiceNumber: awaitingPayment ? null : await nextNumber(tx, "INV"),
          userId,
          branchId,
          vendorId: shop.vendorId,
          paymentMethod: input.paymentMethod,
          fulfilment: input.fulfilment,
          pickupCode: pickup ? randomDigits(4) : null,
          // A pickup keeps the customer's contact; the address is the shop's.
          shippingAddress: address
            ? {
                name: address.name,
                phone: address.phone,
                line1: address.line1,
                line2: address.line2,
                landmark: address.landmark,
                city: address.city,
                state: address.state,
                pincode: address.pincode,
                type: address.type,
                lat: point?.lat ?? null,
                lng: point?.lng ?? null,
              }
            : { name: customer.name, phone: customer.phone ?? "", line1: `Pickup at ${shop.vendorName}`, line2: vendor.address, landmark: null, city: "", state: "", pincode: "", type: "OTHER", lat: null, lng: null },
          itemsMrp: summary.itemsMrp,
          itemsTotal: summary.itemsTotal,
          couponId: coupon?.id,
          couponCode: coupon?.code,
          couponDiscount: summary.couponDiscount,
          coinsUsed: summary.coinsUsed,
          deliveryFee: summary.deliveryFee,
          payable: summary.payable,
          membershipId: membershipUsed > 0 ? member!.id : null,
          membershipUsed,
          paymentStatus: toPay === 0 && (membershipUsed > 0 || online) ? "PAID" : "PENDING",
          coinsToEarn: summary.coinsToEarn,
          distanceKm,
          commissionBps: vendor.commissionBps,
          commissionAmount,
          // Coupons and coins are platform-funded, so they never reduce what the vendor earns.
          vendorEarning: summary.itemsTotal - commissionAmount + summary.deliveryFee,
          customerNote: input.note,
          idempotencyKey,
          requestHash: idempotencyKey ? requestHash : undefined,
          history: { create: { status: awaitingPayment ? "AWAITING_PAYMENT" : "PLACED", actorId: userId, actorRole: "CUSTOMER" } },
        },
      });

      for (const line of lines) {
        const change = await applyListingStockChange(tx, {
          listingId: line.listingId!,
          delta: -line.quantity,
          type: "SALE",
          reason: `Order ${created.orderNumber}`,
          orderId: created.id,
          actorId: userId,
        });
        if (change?.crossedLow) lowStock.push(change);
        // One order line per price: "2 × ₹80" from a clearance batch, "3 × ₹100" from the next.
        // Cost comes from the batches the units actually left, so profit is exact per sale.
        const bill = billLines(change?.batches ?? []);
        const charged = bill.reduce((sum, part) => sum + part.price * part.quantity, 0);
        // Cannot happen under the listing lock; refuse rather than charge a total nobody quoted.
        if (charged !== line.lineTotal) throw new AppError("PRICE_CHANGED", "Prices changed while you were checking out. Please review your order again.");
        for (const part of bill) {
          const costTotal = batchCostTotal(part.splits);
          await tx.orderItem.create({
            data: {
              orderId: created.id,
              productId: line.product.id,
              variantId: line.variant.id,
              productName: line.product.name,
              variantLabel: line.variant.label,
              sku: line.variant.sku,
              imageUrl: line.product.imageUrl,
              mrp: part.mrp,
              price: part.price,
              costPrice: unitCost(costTotal, part.quantity),
              costTotal,
              quantity: part.quantity,
              lineTotal: part.price * part.quantity,
              batches: { create: part.splits.map((split) => ({ batchId: split.batchId, quantity: split.quantity, unitPrice: split.unitPrice, costPrice: split.costPrice })) },
            },
          });
        }
        await tx.product.update({ where: { id: line.product.id }, data: { soldCount: { increment: line.quantity } } });
      }

      if (coupon) {
        // Conditional increment enforces the global usage limit under concurrency.
        const { count } = await tx.coupon.updateMany({
          where: { id: coupon.id, ...(coupon.usageLimit !== null ? { usedCount: { lt: coupon.usageLimit } } : {}) },
          data: { usedCount: { increment: 1 } },
        });
        if (count === 0) throw new AppError("COUPON_INVALID", "This coupon has just been fully redeemed");
        await tx.couponRedemption.create({
          data: { couponId: coupon.id, userId, orderId: created.id, discount: summary.couponDiscount },
        });
      }

      if (membershipUsed > 0) await spendMembershipOnOrder(tx, member!.id, { id: created.id, orderNumber: created.orderNumber, amount: membershipUsed, payable: summary.payable, actorId: userId });

      if (summary.coinsUsed > 0) {
        await changeCoins(tx, {
          userId,
          amount: -summary.coinsUsed,
          type: "REDEEM",
          orderId: created.id,
          note: `Redeemed on ${created.orderNumber}`,
        });
      }

      if (fromCart) await tx.cartItem.deleteMany({ where: { userId, variantId: { in: lines.map((line) => line.variant.id) } } });
      return created;
    });
  } catch (error) {
    // A concurrent request with the same key committed first; ours waited on the unique index and failed.
    const previous = idempotencyKey ? await replayOrder(userId, idempotencyKey, requestHash) : null;
    if (previous) return previous;
    throw error;
  }

  if (order.status === "AWAITING_PAYMENT") {
    // Nobody hears about the order until it is paid, but the stock is already taken.
    const { vendorId } = order;
    if (vendorId) inBackground(() => notifyLowStock(vendorId, lowStock));
    // Frees stock of abandoned payments without waiting for the cron job.
    inBackground(() => sweepPayments());
    return receipt(order);
  }
  inBackground(() => notifyOrderPlaced(order.id));
  inBackground(() => onOrderPlaced(order.id, lowStock));
  return receipt(order);
}

const statusFilter: Record<NonNullable<CustomerOrderListQuery["status"]>, OrderStatus[]> = {
  active: ["AWAITING_PAYMENT", "PLACED", "CONFIRMED", "PACKED", "RIDER_ASSIGNED", "OUT_FOR_DELIVERY", "READY_FOR_PICKUP"],
  delivered: ["DELIVERED"],
  cancelled: ["CANCELLED"],
  returns: ["RETURN_REQUESTED", "RETURNED", "RETURN_REJECTED"],
};

export async function listOrders(userId: string, query: CustomerOrderListQuery) {
  const where: Prisma.OrderWhereInput = { userId, ...(query.status ? { status: { in: statusFilter[query.status] } } : {}) };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toSkipTake(query),
      select: {
        id: true,
        orderNumber: true,
        status: true,
        payable: true,
        createdAt: true,
        deliveredAt: true,
        items: { select: { productName: true, imageUrl: true, quantity: true }, take: 4 },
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

type PaymentWithRefunds = { gatewayPaymentId: string | null; refunds: { amount: number; status: string; createdAt: Date; gatewayPaymentId: string }[] };

/** The order's own refund; a FAILED one is still "on its way" to the customer, as we finish it by hand. */
function refundView(payment: PaymentWithRefunds | null) {
  const refund = payment?.refunds.find((row) => row.gatewayPaymentId === payment.gatewayPaymentId);
  return refund ? { amount: refund.amount, done: refund.status === "PROCESSED", requestedAt: refund.createdAt } : null;
}

export async function getOrder(userId: string, orderId: string) {
  const [order, settings] = await Promise.all([
    prisma.order.findFirst({
      where: { id: orderId, userId },
      include: {
        items: { include: { product: { select: { slug: true } } } },
        history: { orderBy: { createdAt: "asc" }, select: { status: true, note: true, createdAt: true } },
        rider: { select: { name: true, phone: true, whatsapp: true, vehicleType: true, vehicleNumber: true } },
        vendor: { select: { id: true, slug: true, shopName: true, phone: true, counterUpi: true, payoutUpi: true } },
        onlinePayment: { select: { status: true, method: true, lastError: true, refunds: { select: { amount: true, status: true, createdAt: true, gatewayPaymentId: true } }, gatewayPaymentId: true } },
        branch: { select: { id: true, name: true, address: true, city: true, pincode: true, lat: true, lng: true } },
      },
    }),
    getSettings(),
  ]);
  if (!order) throw AppError.notFound("Order");
  // The shop's commission, earnings, cost prices and the admin's note are not the customer's business.
  const { adminNote: _adminNote, commissionBps: _bps, commissionAmount: _commission, vendorEarning: _earning, payoutId: _payout, gatewayFee: _gatewayFee, paymentDueAt, onlineReturn, replaceAtShop, refundAtShop, onlinePayment, vendor, ...visible } = order;
  const isPickup = order.fulfilment === "PICKUP";
  const waiting = isPickup && ["PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP"].includes(order.status);
  // A delivery paid by UPI first leaves the shop only once the shop confirms the money.
  const upiFirst = !isPickup && order.paymentMethod === "UPI_TO_SHOP" && ["PLACED", "CONFIRMED", "PACKED"].includes(order.status);

  const reviewed = await prisma.review.findMany({
    where: { userId, productId: { in: order.items.map((item) => item.productId) } },
    select: { productId: true },
  });
  const reviewedIds = new Set(reviewed.map((review) => review.productId));
  const reachedAt = new Map(order.history.map((entry) => [entry.status, entry.createdAt]));

  return {
    ...visible,
    items: order.items.map(({ product, costPrice: _cost, costTotal: _costTotal, ...item }) => ({
      ...item,
      productSlug: product.slug,
      canReview: order.status === "DELIVERED" && !reviewedIds.has(item.productId),
    })),
    vendor: vendor ? { id: vendor.id, slug: vendor.slug, shopName: vendor.shopName, phone: vendor.phone } : null,
    timeline: (isPickup ? PICKUP_TIMELINE_STEPS : TIMELINE_STEPS).map((status) => ({ status, at: reachedAt.get(status) ?? null })),
    /** Pickup orders: what to show at the counter and where to pay. */
    pickup: isPickup
      ? {
          code: waiting ? order.pickupCode : null,
          shopUpi: vendor?.counterUpi ?? vendor?.payoutUpi ?? null,
          paid: order.paymentStatus === "PAID",
          paymentClaimed: order.paymentClaimedAt !== null,
          shopAddress: order.branch ? [order.branch.address, order.branch.city, order.branch.pincode].filter(Boolean).join(", ") : null,
        }
      : null,
    /** Delivery paid by UPI to the shop before it is sent. */
    upiToShop:
      !isPickup && order.paymentMethod === "UPI_TO_SHOP"
        ? { shopUpi: vendor?.counterUpi ?? vendor?.payoutUpi ?? null, paid: order.paymentStatus === "PAID", paymentClaimed: order.paymentClaimedAt !== null }
        : null,
    /** Paid through Razorpay: how far the payment is, and the refund if there is one. */
    onlinePayment:
      order.paymentMethod === "ONLINE"
        ? {
            paid: order.paymentStatus === "PAID",
            method: onlinePayment?.method ?? null,
            lastError: onlinePayment?.lastError ?? null,
            payBefore: paymentDueAt,
            refund: refundView(onlinePayment),
          }
        : null,
    /** The shop's return rules when this order was placed. */
    returns: { online: onlineReturn, replaceAtShop, refundAtShop },
    actions: {
      canPayOnline: order.status === "AWAITING_PAYMENT" && paymentDueAt !== null && paymentDueAt > new Date(),
      canCancel: canCustomerCancel(order.status),
      canReturn: order.onlineReturn && canRequestReturn(order.status, order.deliveredAt, settings.returnWindowDays),
      canClaimUpi: (waiting || upiFirst) && order.paymentStatus !== "PAID",
      canDeliverInstead: waiting,
    },
  };
}

async function ownedOrder(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId }, select: { id: true, status: true, deliveredAt: true, onlineReturn: true } });
  if (!order) throw AppError.notFound("Order");
  return order;
}

export async function cancelOrder(userId: string, orderId: string, reason: string) {
  const order = await ownedOrder(userId, orderId);
  if (!canCustomerCancel(order.status)) {
    throw new AppError("INVALID_TRANSITION", "This order can no longer be cancelled. Please contact support.");
  }
  return transitionOrder(orderId, "CANCELLED", { actor: { id: userId, role: "CUSTOMER" }, reason });
}

export async function requestReturn(userId: string, orderId: string, reason: string) {
  const [order, settings] = await Promise.all([ownedOrder(userId, orderId), getSettings()]);
  if (!order.onlineReturn) throw new AppError("INVALID_TRANSITION", "This shop does not take returns online. Please visit or call the shop.");
  if (!canRequestReturn(order.status, order.deliveredAt, settings.returnWindowDays)) {
    throw new AppError("INVALID_TRANSITION", "This order is not eligible for return");
  }
  return transitionOrder(orderId, "RETURN_REQUESTED", { actor: { id: userId, role: "CUSTOMER" }, reason });
}

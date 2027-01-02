import { prisma } from "../../infra/db/prisma.js";
import { logger } from "../../infra/logging/logger.js";
import { inBackground, notifyOrderPlaced, sendCustomerNotice } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { gatewaySecrets, paymentGateway } from "../../integrations/payments/payment-gateway.js";
import type { GatewayPayment } from "../../integrations/payments/payment-gateway.port.js";
import { validCheckoutSignature, validWebhookSignature } from "../../integrations/payments/signature.js";
import { AppError } from "../../shared/errors/app-error.js";
import { randomDigits } from "../../shared/utils/crypto.js";
import { onOrderPlaced } from "../orders/order-events.js";
import { ONLINE_PAYMENT_MINUTES } from "../orders/order-status.js";
import { placePaidOrder, transitionOrder } from "../orders/order-transitions.js";
import type { Actor } from "../orders/orders.types.js";
import { getSettings } from "../settings/settings.service.js";
import { HANDLED_EVENTS, webhookEvent, webhookName, type ConfirmOnlinePaymentInput } from "./payments.schema.js";
import { applyRefundStatus, bookRefund, sendBookedRefunds } from "./refunds.service.js";

/**
 * Online payment of an order (ADR 0013). The order waits as AWAITING_PAYMENT, holding its stock,
 * and reaches the shop only when Razorpay itself says the money was captured: by signed webhook,
 * or by our own question to its API. What the browser or app claims is never enough.
 */

const SYSTEM: Actor = { id: "system", role: "SYSTEM" };

/** Everything the client needs to open Razorpay's checkout window. Calling it again reopens the same payment. */
export async function startPayment(userId: string, orderId: string, now = new Date()) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId, paymentMethod: "ONLINE" },
    select: { id: true, orderNumber: true, status: true, payable: true, membershipUsed: true, paymentDueAt: true, shippingAddress: true, user: { select: { name: true, email: true, phone: true } }, onlinePayment: true },
  });
  if (!order) throw AppError.notFound("Order");
  if (order.status !== "AWAITING_PAYMENT" || !order.paymentDueAt) throw AppError.conflict("This order is not waiting for a payment");
  if (order.paymentDueAt <= now) throw AppError.conflict("The time to pay for this order is over. Please order again.");

  const gateway = paymentGateway();
  const payment = order.onlinePayment ?? (await createPayment({ id: order.id, orderNumber: order.orderNumber, amount: order.payable - order.membershipUsed }));
  const contact = (order.shippingAddress as { phone?: string }).phone || order.user.phone;
  return {
    keyId: gateway.keyId,
    gatewayOrderId: payment.gatewayOrderId,
    amount: payment.amount,
    currency: "INR" as const,
    expiresAt: order.paymentDueAt,
    storeName: (await getSettings()).storeName,
    prefill: { name: order.user.name, email: order.user.email, contact: contact ?? null },
  };
}

async function createPayment(order: { id: string; orderNumber: string; amount: number }) {
  let created: { id: string };
  try {
    // Razorpay refuses a receipt it has seen, so a retry after a crash needs a fresh one.
    created = await paymentGateway().createOrder({ amount: order.amount, receipt: `${order.orderNumber}-${randomDigits(6)}`, notes: { orderNumber: order.orderNumber } });
  } catch (error) {
    logger.error({ err: error, orderId: order.id }, "Could not start an online payment");
    throw AppError.serviceUnavailable("Online payment is not available right now. Please try again in a minute.");
  }
  // Two taps at once: the first saved one wins, and the customer only ever sees that one.
  await prisma.onlinePayment.createMany({ data: [{ orderId: order.id, gatewayOrderId: created.id, amount: order.amount }], skipDuplicates: true });
  return prisma.onlinePayment.findUniqueOrThrow({ where: { orderId: order.id } });
}

/** The client says the payment went through: check the signature, then ask Razorpay. */
export async function confirmPayment(userId: string, orderId: string, input: ConfirmOnlinePaymentInput) {
  const payment = await prisma.onlinePayment.findFirst({ where: { orderId, order: { userId } } });
  if (!payment) throw AppError.notFound("Payment");
  if (!validCheckoutSignature({ orderId: payment.gatewayOrderId, paymentId: input.paymentId, signature: input.signature }, gatewaySecrets().checkout)) {
    throw AppError.badRequest("This payment could not be verified");
  }
  // Razorpay unreachable or still capturing: not an error, the webhook finishes the order.
  await syncPayment(payment.gatewayOrderId).catch((error: unknown) => logger.warn({ err: error, orderId }, "Could not check a payment; waiting for the webhook"));
}

/** Asks Razorpay what was paid for one of its orders and applies it. */
async function syncPayment(gatewayOrderId: string) {
  const payments = await paymentGateway().paymentsOf(gatewayOrderId);
  for (const payment of payments) if (payment.status === "captured") await applyCapture(payment);
}

/**
 * Money arrived. Safe to run many times and in parallel: the row lock lets one caller through at a
 * time. Money for an order that is gone, or a second payment for the same order, is refunded.
 */
export async function applyCapture(captured: GatewayPayment) {
  const outcome = await prisma.$transaction(async (tx) => {
    // A no-op update as the lock, like lockListing: raw SQL would miss the connection's schema.
    await tx.onlinePayment.updateMany({ where: { gatewayOrderId: captured.orderId ?? "" }, data: { amount: { increment: 0 } } });
    const payment = await tx.onlinePayment.findUnique({ where: { gatewayOrderId: captured.orderId ?? "" } });
    if (!payment) return null;
    if (captured.currency !== "INR" || captured.amount !== payment.amount) {
      logger.error({ paymentId: captured.id, orderId: payment.orderId }, "Captured amount differs from the order; not applied");
      return null;
    }
    if (payment.gatewayPaymentId === captured.id) return null;
    if (payment.status === "PAID") {
      await bookRefund(tx, { id: payment.id, gatewayPaymentId: captured.id, amount: captured.amount }, "Paid twice");
      return { orderId: payment.orderId, placed: false };
    }
    if (captured.fee === null) logger.warn({ paymentId: captured.id }, "Captured payment without a fee; it is not in our books");
    await tx.onlinePayment.update({
      where: { id: payment.id },
      data: { status: "PAID", gatewayPaymentId: captured.id, method: captured.method, fee: captured.fee, tax: captured.tax, lastError: null, paidAt: new Date() },
    });
    const placed = await placePaidOrder(tx, payment.orderId, { reference: captured.id, gatewayFee: captured.fee ?? 0 });
    if (!placed) await bookRefund(tx, { id: payment.id, gatewayPaymentId: captured.id, amount: captured.amount }, "Paid after the order was cancelled");
    return { orderId: payment.orderId, placed };
  });
  if (!outcome) return;
  const { orderId, placed } = outcome;
  if (!placed) return inBackground(() => sendBookedRefunds({ orderId }));
  inBackground(() => notifyOrderPlaced(orderId));
  inBackground(() => onOrderPlaced(orderId, []));
  inBackground(async () => {
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: { userId: true, orderNumber: true } });
    await sendCustomerNotice(order.userId, (customerName) => emails.payments.paymentReceived({ orderNumber: order.orderNumber, customerName, amount: captured.amount, reference: captured.id }));
  });
}

/** One attempt failed. The order keeps waiting: the next try, or a late answer from the bank, can still succeed. */
async function applyFailure(failed: GatewayPayment) {
  const reason = (failed.error ?? "The payment failed").slice(0, 300);
  const waiting = { gatewayOrderId: failed.orderId ?? "", status: "CREATED" as const, order: { status: "AWAITING_PAYMENT" as const } };
  const first = await prisma.onlinePayment.updateMany({ where: { ...waiting, lastError: null }, data: { lastError: reason } });
  if (first.count === 0) {
    await prisma.onlinePayment.updateMany({ where: waiting, data: { lastError: reason } });
    return;
  }
  const payment = await prisma.onlinePayment.findUniqueOrThrow({ where: { gatewayOrderId: waiting.gatewayOrderId }, select: { amount: true, order: { select: { userId: true, orderNumber: true } } } });
  // One email per order, not one per attempt.
  inBackground(() => sendCustomerNotice(payment.order.userId, (customerName) => emails.payments.paymentFailed({ orderNumber: payment.order.orderNumber, customerName, amount: payment.amount, reason })));
}

/**
 * Razorpay's webhook. It delivers at least once, in any order, and retries for a day on anything
 * but a 2xx, so each step is safe to repeat and an error here simply asks for the next retry.
 */
export async function handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
  const secret = gatewaySecrets().webhook;
  if (!rawBody || !signature || !validWebhookSignature(rawBody, signature, secret)) throw AppError.unauthorized("Invalid webhook signature");
  const body: unknown = JSON.parse(rawBody.toString("utf8"));
  if (!HANDLED_EVENTS.includes(webhookName.parse(body).event)) return;
  const message = webhookEvent.parse(body);
  switch (message.event) {
    case "payment.captured":
    case "order.paid":
      return applyCapture(message.payload.payment.entity);
    case "payment.failed":
      return applyFailure(message.payload.payment.entity);
    case "refund.processed":
    case "refund.failed":
      return applyRefundStatus(message.payload.refund.entity);
  }
}

/** Ends orders nobody paid in time, after asking Razorpay one last time, and re-sends refunds that did not get through. */
export async function sweepPayments(now = new Date()) {
  const overdue = await prisma.order.findMany({
    where: { status: "AWAITING_PAYMENT", paymentDueAt: { lte: now } },
    orderBy: { paymentDueAt: "asc" },
    take: 100,
    select: { id: true, onlinePayment: { select: { gatewayOrderId: true } } },
  });
  let cancelled = 0;
  for (const order of overdue) {
    try {
      if (order.onlinePayment) await syncPayment(order.onlinePayment.gatewayOrderId);
      const { status } = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
      if (status !== "AWAITING_PAYMENT") continue;
      await transitionOrder(order.id, "CANCELLED", { actor: SYSTEM, reason: `Not paid within ${ONLINE_PAYMENT_MINUTES} minutes` });
      cancelled += 1;
    } catch (error) {
      logger.warn({ err: error, orderId: order.id }, "Unpaid order not closed; the next sweep retries it");
    }
  }
  return { cancelled, refundsSent: await sendBookedRefunds() };
}

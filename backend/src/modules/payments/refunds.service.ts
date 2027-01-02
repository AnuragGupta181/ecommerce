import { prisma, type Db } from "../../infra/db/prisma.js";
import { logger } from "../../infra/logging/logger.js";
import { inBackground, sendCustomerNotice } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { paymentGateway } from "../../integrations/payments/payment-gateway.js";
import { GatewayRejected, type GatewayRefund } from "../../integrations/payments/payment-gateway.port.js";

/**
 * Refunds of online payments. A refund is first a REQUESTED row, written in the same transaction
 * as the cancel or return that caused it, and sent to Razorpay after commit. The sweep sends again
 * whatever did not get through, so a crash or an outage never loses a customer's money.
 */

/** Books the refund of one captured payment; asking twice changes nothing. */
export async function bookRefund(db: Db, payment: { id: string; gatewayPaymentId: string; amount: number }, reason: string) {
  await db.onlineRefund.createMany({
    data: [{ paymentId: payment.id, gatewayPaymentId: payment.gatewayPaymentId, amount: payment.amount, reason: reason.slice(0, 300) }],
    skipDuplicates: true,
  });
}

// NOT FINAL: the return rules changed on 2027-01-02 (ADR 0016). A counter return is paid in cash and for the
// returned items only, but this refunds the whole order. Recheck: docs/RAZORPAY.md, "Code to correct".
/** For a cancel or return: books the refund when the order was paid online. */
export async function bookOrderRefund(db: Db, orderId: string, reason: string) {
  const payment = await db.onlinePayment.findUnique({ where: { orderId }, select: { id: true, gatewayPaymentId: true, amount: true } });
  if (payment?.gatewayPaymentId) await bookRefund(db, { ...payment, gatewayPaymentId: payment.gatewayPaymentId }, reason);
}

const STATUS = { pending: "PENDING", processed: "PROCESSED", failed: "FAILED" } as const;

/** Records what Razorpay says about a refund; webhooks can repeat and arrive in any order. */
export async function applyRefundStatus(result: GatewayRefund) {
  const refund = await prisma.onlineRefund.findUnique({ where: { gatewayPaymentId: result.paymentId }, include: { payment: { select: { orderId: true, gatewayPaymentId: true } } } });
  // Made by hand in the Razorpay dashboard, or a payment of another system on the same account.
  if (!refund) return logger.warn({ refundId: result.id, paymentId: result.paymentId }, "Refund without a booking in our database");
  const status = STATUS[result.status];
  // A late "pending" never undoes a final answer.
  const { count } = await prisma.onlineRefund.updateMany({
    where: { id: refund.id, status: { in: status === "PENDING" ? ["REQUESTED"] : ["REQUESTED", "PENDING"] } },
    data: { status, gatewayRefundId: result.id, lastError: status === "FAILED" ? "Razorpay could not complete the refund" : null },
  });
  if (count === 0) return;
  if (status === "FAILED") return logger.error({ refundId: refund.id, orderId: refund.payment.orderId }, "Online refund failed; refund the customer by hand");
  // A refunded second payment leaves the order paid by the first.
  if (refund.gatewayPaymentId === refund.payment.gatewayPaymentId) {
    await prisma.order.updateMany({ where: { id: refund.payment.orderId, status: { in: ["CANCELLED", "RETURNED"] } }, data: { paymentStatus: "REFUNDED" } });
  }
  // Told once: when Razorpay first takes it, not again when the bank is done.
  if (refund.status !== "REQUESTED") return;
  const order = await prisma.order.findUniqueOrThrow({ where: { id: refund.payment.orderId }, select: { userId: true, orderNumber: true } });
  inBackground(() => sendCustomerNotice(order.userId, (customerName) => emails.payments.refundIssued({ orderNumber: order.orderNumber, customerName, amount: refund.amount, reference: result.id })));
}

async function sendRefund(refund: { id: string; gatewayPaymentId: string; amount: number; attempts: number }) {
  try {
    // A lost answer repeats the same key and gets the first refund back; only a refusal moves to a new key.
    const result = await paymentGateway().refund({ paymentId: refund.gatewayPaymentId, amount: refund.amount, idempotencyKey: `${refund.id}-${refund.attempts}` });
    await applyRefundStatus({ ...result, paymentId: refund.gatewayPaymentId });
    return true;
  } catch (error) {
    const refused = error instanceof GatewayRejected;
    logger.error({ err: error, refundId: refund.id, refused }, "Online refund not accepted yet; the next sweep retries it");
    await prisma.onlineRefund.updateMany({
      where: { id: refund.id, status: "REQUESTED", attempts: refund.attempts },
      data: { lastError: (error instanceof Error ? error.message : String(error)).slice(0, 300), ...(refused ? { attempts: { increment: 1 } } : {}) },
    });
    return false;
  }
}

/** Sends booked refunds that Razorpay has not accepted yet: one order's, or all of them. */
export async function sendBookedRefunds(scope: { orderId?: string } = {}) {
  const booked = await prisma.onlineRefund.findMany({
    where: { status: "REQUESTED", ...(scope.orderId ? { payment: { orderId: scope.orderId } } : {}) },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: { id: true, gatewayPaymentId: true, amount: true, attempts: true },
  });
  let sent = 0;
  for (const refund of booked) if (await sendRefund(refund)) sent += 1;
  return sent;
}

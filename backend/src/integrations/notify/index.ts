import { waitUntil } from "@vercel/functions";
import type { NotificationChannel, NotificationType, OrderStatus, RecipientType } from "../../generated/prisma/enums.js";
import { env, isProduction } from "../../config/env.js";
import { logger } from "../../infra/logging/logger.js";
import { prisma } from "../../infra/db/prisma.js";
import { getSettings } from "../../modules/settings/settings.service.js";
import { sendEmail } from "../email/email.js";
import { emails, renderEmail, renderText, type EmailContent, type NotifyOrder, type NotifyRider, type ShippingAddress } from "./templates.js";
import { orderStatusCopy, type ReturnNotice } from "./templates/orders.js";
import type { SendResult } from "./types.js";
import { sendWhatsApp } from "../whatsapp/whatsapp.js";

// ───────────────────────── background execution ─────────────────────────

const pending = new Set<Promise<unknown>>();

/**
 * Runs side effects (emails, WhatsApp) after the response path without blocking it.
 * Errors are logged, never thrown. On Vercel the instance may be paused the moment the response is
 * out, so `waitUntil` keeps it running until the task ends; elsewhere it does nothing. Tests call `flushNotifications()` to await them.
 */
export function inBackground(task: () => Promise<unknown>): void {
  const promise = task()
    .catch((error: unknown) => logger.error({ err: error }, "Background notification task failed"))
    .finally(() => pending.delete(promise));
  pending.add(promise);
  waitUntil(promise);
}

export async function flushNotifications(): Promise<void> {
  while (pending.size > 0) await Promise.allSettled([...pending]);
}

// ───────────────────────── low-level delivery ─────────────────────────

type Delivery = {
  channel: NotificationChannel;
  recipientType: RecipientType;
  recipient: string | null | undefined;
  template: string;
  subject?: string;
  body: string;
  orderId?: string;
  send: (to: string) => Promise<SendResult>;
};

async function deliver({ channel, recipientType, recipient, template, subject, body, orderId, send }: Delivery): Promise<SendResult> {
  const result: SendResult = recipient ? await send(recipient) : { status: "SKIPPED", reason: "No recipient address" };

  await prisma.notificationLog.create({
    data: {
      channel,
      recipientType,
      recipient: recipient ?? "-",
      template,
      subject: subject ?? null,
      body,
      status: result.status,
      error: result.status === "FAILED" ? result.error : result.status === "SKIPPED" ? result.reason : null,
      providerRef: result.status === "SENT" ? result.providerRef : null,
      orderId,
    },
  });

  if (result.status === "FAILED") {
    logger.warn({ channel, template, orderId, error: result.error }, "Notification delivery failed");
  }
  return result;
}

const REDACTED = "[redacted]";
type Recipient = { recipientType: RecipientType; to: string | null | undefined; orderId?: string };

/** Sends one template by email. The subject can carry a code too, so both are kept out of the log. */
async function deliverEmail({ recipientType, to, orderId }: Recipient, email: EmailContent) {
  const { storeName, supportEmail } = await getSettings();
  const rendered = renderEmail({ storeName, supportEmail }, email);
  return deliver({
    channel: "EMAIL",
    recipientType,
    recipient: to,
    template: email.template,
    subject: email.sensitive ? REDACTED : rendered.subject,
    body: email.sensitive ? REDACTED : rendered.text,
    orderId,
    send: (address) => sendEmail({ to: address, ...rendered }),
  });
}

function deliverWhatsApp({ recipientType, to, orderId }: Recipient, template: string, text: string) {
  return deliver({ channel: "WHATSAPP", recipientType, recipient: to, template, body: text, orderId, send: (phone) => sendWhatsApp(phone, text) });
}

export type Notice = Recipient & { email: EmailContent };

/** Emails one of the templates in `templates/` and records it in the delivery log; never throws. */
export async function sendNotice({ email, ...recipient }: Notice) {
  try {
    await deliverEmail(recipient, email);
  } catch (error) {
    logger.error({ err: error, template: email.template }, "Notice failed");
  }
}

/** Emails a customer we only know by user id; does nothing for an unknown id. Never throws. */
export async function sendCustomerNotice(userId: string, build: (name: string) => EmailContent) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
  if (user) await sendNotice({ recipientType: "CUSTOMER", to: user.email, email: build(user.name) });
}

/** One plain WhatsApp message (coins alerts, pickup reminders); logged like every delivery, never throws. */
export async function sendWhatsAppText(notice: { recipientType: RecipientType; to: string | null | undefined; template: string; text: string; orderId?: string }) {
  try {
    await deliverWhatsApp(notice, notice.template, notice.text);
  } catch (error) {
    logger.error({ err: error, template: notice.template }, "WhatsApp notice failed");
  }
}

export async function createInAppNotification(
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  data?: Record<string, string>,
) {
  await prisma.notification.create({ data: { userId, type, title, body, data } });
}

// ───────────────────────── order loading ─────────────────────────

async function loadOrder(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: { select: { productName: true, variantLabel: true, quantity: true, lineTotal: true } },
      user: { select: { id: true, name: true, email: true, phone: true } },
      rider: true,
    },
  });
  if (!order) throw new Error(`Order ${orderId} not found for notification`);
  const notifyOrder: NotifyOrder = {
    orderNumber: order.orderNumber,
    payable: order.payable,
    membershipUsed: order.membershipUsed,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    fulfilment: order.fulfilment,
    shippingAddress: order.shippingAddress as ShippingAddress,
    items: order.items,
    user: order.user,
  };
  return { order, notifyOrder };
}

// ───────────────────────── business notifications ─────────────────────────

export async function notifyOrderPlaced(orderId: string) {
  const [{ order, notifyOrder }, settings] = await Promise.all([loadOrder(orderId), getSettings()]);
  const admin = emails.orders.orderPlacedAdmin(notifyOrder);

  await Promise.all([
    createInAppNotification(order.userId, "ORDER", "Order placed", `Your order ${order.orderNumber} has been placed.`, {
      orderId: order.id,
    }),
    deliverEmail({ recipientType: "CUSTOMER", to: order.user.email, orderId }, emails.orders.orderPlacedCustomer(notifyOrder)),
    deliverEmail({ recipientType: "ADMIN", to: settings.adminEmail, orderId }, admin),
    deliverWhatsApp({ recipientType: "ADMIN", to: settings.adminWhatsapp, orderId }, admin.template, renderText(admin)),
  ]);
}

/** Tells the shop about its new order, with the customer's address and a map link. */
export async function notifyVendorOrderPlaced(orderId: string, vendor: { shopName: string; email: string }) {
  const { notifyOrder } = await loadOrder(orderId);
  await sendNotice({ recipientType: "VENDOR", to: vendor.email, orderId, email: emails.orders.orderPlacedVendor(notifyOrder, vendor.shopName, vendorOrderUrl(orderId)) });
}

const vendorOrderUrl = (orderId: string) => `${env.PORTAL_URL}/vendor/orders/${orderId}`;

/** Customer, rider and admin all receive the order ID with the rider's name and number. */
export async function notifyRiderAssigned(orderId: string) {
  const [{ order, notifyOrder }, settings] = await Promise.all([loadOrder(orderId), getSettings()]);
  if (!order.rider) throw new Error(`Order ${orderId} has no rider`);
  const rider: NotifyRider = order.rider;
  const customer = emails.orders.riderAssignedCustomer(notifyOrder, rider);
  const toRider = emails.orders.riderAssignedRider(notifyOrder, rider);
  const admin = emails.orders.riderAssignedAdmin(notifyOrder, rider);
  const customerPhone = notifyOrder.shippingAddress.phone || order.user.phone;

  await Promise.all([
    createInAppNotification(
      order.userId,
      "ORDER",
      "Delivery partner assigned",
      `${rider.name} (${rider.phone}) will deliver your order ${order.orderNumber}.`,
      { orderId: order.id },
    ),
    deliverEmail({ recipientType: "CUSTOMER", to: order.user.email, orderId }, customer),
    deliverWhatsApp({ recipientType: "CUSTOMER", to: customerPhone, orderId }, customer.template, renderText(customer)),
    deliverEmail({ recipientType: "RIDER", to: rider.email, orderId }, toRider),
    deliverWhatsApp({ recipientType: "RIDER", to: rider.whatsapp ?? rider.phone, orderId }, toRider.template, renderText(toRider)),
    deliverEmail({ recipientType: "ADMIN", to: settings.adminEmail, orderId }, admin),
    deliverWhatsApp({ recipientType: "ADMIN", to: settings.adminWhatsapp, orderId }, admin.template, renderText(admin)),
  ]);
}

/** Emails the customer about every status; the shop hears about a cancel it did not do itself. */
export async function notifyOrderStatus(orderId: string, status: OrderStatus, reason?: string | null, byVendor = false) {
  const copy = orderStatusCopy[status];
  if (!copy) return;
  const { order, notifyOrder } = await loadOrder(orderId);
  const shop = order.vendorId ? await prisma.vendor.findUnique({ where: { id: order.vendorId }, select: { shopName: true, email: true } }) : null;
  const message = copy.message({
    riderName: order.rider?.name,
    riderPhone: order.rider?.phone,
    coinsEarned: order.coinsEarned,
    reason,
    pickupCode: order.pickupCode,
    shopName: shop?.shopName,
  });

  const tasks: Promise<unknown>[] = [
    createInAppNotification(order.userId, "ORDER", copy.title, `${order.orderNumber}: ${message}`, { orderId: order.id }),
    deliverEmail({ recipientType: "CUSTOMER", to: order.user.email, orderId }, emails.orders.orderStatus(notifyOrder, status, copy.title, message)),
  ];
  if (shop && !byVendor && status === "CANCELLED") {
    tasks.push(deliverEmail({ recipientType: "VENDOR", to: shop.email, orderId }, emails.orders.orderCancelledVendor(notifyOrder, reason, vendorOrderUrl(orderId))));
  }
  // The pickup code goes where the customer will look for it at the shop.
  if (status === "READY_FOR_PICKUP") {
    const phone = (order.shippingAddress as { phone?: string } | null)?.phone;
    tasks.push(deliverWhatsApp({ recipientType: "CUSTOMER", to: phone, orderId }, "pickup_ready", `GroLo: ${order.orderNumber} ${message}`));
  }
  await Promise.all(tasks);
}

const returnReasonText = { CHANGED_MIND: "Changed their mind", DAMAGED: "Damaged", EXPIRED: "Expired", WRONG_ITEM: "Wrong item" } as const;

async function loadReturn(returnId: string) {
  const row = await prisma.orderReturn.findUniqueOrThrow({
    where: { id: returnId },
    include: {
      items: { include: { orderItem: { select: { productName: true, variantLabel: true } } } },
      order: { select: { id: true, orderNumber: true, userId: true, user: { select: { name: true, email: true, phone: true } }, branch: { select: { address: true, city: true, pincode: true } } } },
      vendor: { select: { shopName: true, email: true } },
    },
  });
  const branch = row.order.branch;
  const notice: ReturnNotice = {
    ...row,
    orderNumber: row.order.orderNumber,
    customerName: row.order.user.name,
    customerPhone: row.order.user.phone,
    items: row.items.map((line) => ({ ...line.orderItem, quantity: line.quantity })),
    reason: returnReasonText[row.reason],
    comeBy: row.expiresAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }),
    shopName: row.vendor?.shopName ?? "the shop",
    shopAddress: branch ? [branch.address, branch.city, branch.pincode].filter(Boolean).join(", ") : "",
  };
  return { row, notice };
}

/** The customer gets the code and the last day to come; the shop hears that goods are coming back. */
export async function notifyReturnOpened(returnId: string) {
  const { row, notice } = await loadReturn(returnId);
  const orderId = row.orderId;
  await Promise.all([
    createInAppNotification(row.order.userId, "ORDER", "Bring the item to the shop", `${notice.orderNumber}: show code ${notice.code} at ${notice.shopName} by ${notice.comeBy}.`, { orderId }),
    deliverEmail({ recipientType: "CUSTOMER", to: row.order.user.email, orderId }, emails.orders.returnOpenedCustomer(notice)),
    ...(row.vendor ? [deliverEmail({ recipientType: "VENDOR", to: row.vendor.email, orderId }, emails.orders.returnRequestedVendor(notice, `${env.PORTAL_URL}/vendor/returns/${returnId}`))] : []),
  ]);
}

/** Tells the customer how the return ended: new item, money back, refused or closed. */
export async function notifyReturnClosed(returnId: string) {
  const { row, notice } = await loadReturn(returnId);
  const { title, message } = emails.orders.returnResult(notice);
  await Promise.all([
    createInAppNotification(row.order.userId, "ORDER", title, `${notice.orderNumber}: ${message}`, { orderId: row.orderId }),
    deliverEmail({ recipientType: "CUSTOMER", to: row.order.user.email, orderId: row.orderId }, emails.orders.returnClosedCustomer(notice)),
  ]);
}

export async function sendPasswordResetOtp(user: { name: string; email: string }, otp: string) {
  const { storeName } = await getSettings();
  await deliverEmail({ recipientType: "CUSTOMER", to: user.email }, emails.account.passwordResetCode(storeName, user.name, otp));
}

/**
 * True when the code is on its way. Sign-up waits for this, unlike other emails: without the code
 * the customer is stuck. Without SMTP (local, tests) a skipped send counts as sent.
 */
export async function sendSignupCode(email: string, code: string): Promise<boolean> {
  const { storeName } = await getSettings();
  const result = await deliverEmail({ recipientType: "CUSTOMER", to: email }, emails.account.signupCode(storeName, code));
  return result.status === "SENT" || (result.status === "SKIPPED" && !isProduction);
}

export async function sendWelcome(user: { name: string; email: string }) {
  const { storeName } = await getSettings();
  await sendNotice({ recipientType: "CUSTOMER", to: user.email, email: emails.account.welcome(storeName, user.name) });
}

import { env } from "../../config/env.js";
import { prisma } from "../../infra/db/prisma.js";
import { inBackground, notifyVendorOrderPlaced, sendNotice } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { refreshCustomerStats } from "../customers/customer-tags.service.js";
import type { StockChangeResult } from "../branch-stock/branch-stock.types.js";
import { postOrderMessage } from "../chat/chat.service.js";

/**
 * After-commit side effects of a new order for the vendor: the "new order" email,
 * a system message in the customer ↔ vendor chat, and low-stock alerts.
 */
export async function onOrderPlaced(orderId: string, lowStock: StockChangeResult[]) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      vendorId: true,
      vendor: { select: { shopName: true, email: true } },
      user: { select: { name: true } },
    },
  });
  if (!order?.vendorId || !order.vendor) return;
  const vendorId = order.vendorId;
  inBackground(() => refreshCustomerStats(vendorId, { userId: order.userId }));

  await Promise.all([
    notifyVendorOrderPlaced(order.id, order.vendor),
    postOrderMessage(order.userId, order.vendorId, order.id, `New order ${order.orderNumber} placed by ${order.user.name}.`),
    notifyLowStock(order.vendorId, lowStock),
  ]);
}

/** One email listing every listing that just crossed its low-stock threshold. */
export async function notifyLowStock(vendorId: string, changes: StockChangeResult[]) {
  if (changes.length === 0) return;
  const [vendor, listings] = await Promise.all([
    prisma.vendor.findUnique({ where: { id: vendorId }, select: { shopName: true, email: true } }),
    prisma.branchVariantStock.findMany({
      where: { id: { in: changes.map((change) => change.listingId) } },
      select: { stock: true, variant: { select: { label: true, product: { select: { name: true } } } }, branch: { select: { name: true } } },
    }),
  ]);
  if (!vendor) return;
  await sendNotice({
    recipientType: "VENDOR",
    to: vendor.email,
    email: emails.shops.lowStock(
      vendor.shopName,
      listings.map((row) => `• ${row.variant.product.name}${row.variant.label !== "Default" ? ` (${row.variant.label})` : ""} at ${row.branch.name}: ${row.stock} left`),
      `${env.PORTAL_URL}/vendor/stock?status=low`,
    ),
  });
}

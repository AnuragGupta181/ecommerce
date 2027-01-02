import { formatINR } from "../../../shared/utils/money.js";
import type { OrderStatus } from "../../../generated/prisma/enums.js";
import type { EmailContent, NotifyOrder, NotifyRider, ShippingAddress } from "./types.js";

const METHOD = { COD: "Cash on Delivery", UPI_ON_DELIVERY: "UPI on Delivery", PAY_AT_SHOP: "Pay at the shop (pickup)", UPI_TO_SHOP: "UPI to the shop" } as const;

function formatAddress(a: ShippingAddress): string {
  return [a.line1, a.line2, a.landmark ? `Near ${a.landmark}` : null, `${a.city}, ${a.state} - ${a.pincode}`].filter(Boolean).join(", ");
}

/** A tap-to-open map of the delivery point, when the order captured coordinates. */
function mapUrl(a: ShippingAddress): string | null {
  return typeof a.lat === "number" && typeof a.lng === "number" ? `https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}` : null;
}

export function itemsText(items: { productName: string; variantLabel: string; quantity: number }[]): string {
  return items.map((item) => `${item.productName}${item.variantLabel !== "Default" ? ` (${item.variantLabel})` : ""} × ${item.quantity}`).join("\n");
}

const amountDue = (order: NotifyOrder) => (order.paymentStatus === "PAID" ? 0 : Math.max(0, order.payable - (order.membershipUsed ?? 0)));

function amountText(order: NotifyOrder): string {
  const due = amountDue(order);
  const member = order.membershipUsed ?? 0;
  if (due === 0) return `${formatINR(order.payable)}, already paid`;
  return `${formatINR(due)} (${METHOD[order.paymentMethod]})${member > 0 ? `; ${formatINR(member)} paid from membership` : ""}`;
}

/** What the rider asks for at the door. */
const collectText = (order: NotifyOrder) => (amountDue(order) === 0 ? "Nothing, already paid" : amountText(order));

export function orderPlacedCustomer(order: NotifyOrder): EmailContent {
  const pickup = order.fulfilment === "PICKUP";
  return {
    template: "order_placed",
    subject: `Order ${order.orderNumber} placed`,
    heading: "Thanks for your order",
    greeting: `Hi ${order.user.name},`,
    lines: ["We've received your order. Here are the details:"],
    details: [
      ["Order ID", order.orderNumber],
      ["Items", itemsText(order.items)],
      ["Amount", amountText(order)],
      pickup ? ["Pickup", "Collect it from the shop"] : ["Delivering to", formatAddress(order.shippingAddress)],
    ],
    closing: [pickup ? "We'll send your pickup code when the order is ready." : "We'll email you when the shop confirms it and when it is on its way."],
  };
}

export function orderPlacedAdmin(order: NotifyOrder): EmailContent {
  return {
    template: "order_placed_admin",
    subject: `New order ${order.orderNumber}`,
    heading: `New order ${order.orderNumber}`,
    details: [
      ["Customer", `${order.user.name} (${order.shippingAddress.phone})`],
      ["Items", itemsText(order.items)],
      ["Amount", amountText(order)],
      ["Address", order.fulfilment === "PICKUP" ? "Pickup at the shop" : formatAddress(order.shippingAddress)],
    ],
  };
}

export function orderPlacedVendor(order: NotifyOrder, shopName: string, portalUrl: string): EmailContent {
  const pickup = order.fulfilment === "PICKUP";
  return {
    template: "order_placed_vendor",
    subject: `New order ${order.orderNumber}`,
    heading: `New order for ${shopName}`,
    details: [
      ["Order ID", order.orderNumber],
      ["Customer", `${order.shippingAddress.name} (${order.shippingAddress.phone})`],
      ["Items", itemsText(order.items)],
      ["Amount", amountText(order)],
      ["Address", pickup ? "Pickup at the shop" : formatAddress(order.shippingAddress)],
      ["Map", pickup ? null : mapUrl(order.shippingAddress)],
    ],
    closing: ["Please confirm and pack it."],
    action: { label: "Open the order", url: portalUrl },
  };
}

export function riderAssignedCustomer(order: NotifyOrder, rider: NotifyRider): EmailContent {
  return {
    template: "rider_assigned",
    subject: `Delivery partner assigned for ${order.orderNumber}`,
    heading: "Your order has a delivery partner",
    greeting: `Hi ${order.user.name},`,
    details: [
      ["Order ID", order.orderNumber],
      ["Delivery partner", rider.name],
      ["Phone", rider.phone],
      ["To pay at delivery", amountText(order)],
    ],
    closing: ["You can call or WhatsApp your delivery partner directly."],
  };
}

export function riderAssignedRider(order: NotifyOrder, rider: NotifyRider): EmailContent {
  const a = order.shippingAddress;
  return {
    template: "rider_assigned",
    subject: `New delivery: ${order.orderNumber}`,
    heading: "New delivery assigned",
    greeting: `Hi ${rider.name},`,
    details: [
      ["Order ID", order.orderNumber],
      ["Customer", a.name],
      ["Customer phone", a.phone],
      ["Address", formatAddress(a)],
      ["Map", mapUrl(a)],
      ["Items", itemsText(order.items)],
      ["Collect", collectText(order)],
    ],
    closing: ["Call the customer before you leave to confirm they are home."],
  };
}

export function riderAssignedAdmin(order: NotifyOrder, rider: NotifyRider): EmailContent {
  return {
    template: "rider_assigned",
    subject: `Rider assigned: ${order.orderNumber}`,
    heading: `Rider assigned to ${order.orderNumber}`,
    details: [
      ["Rider", `${rider.name} (${rider.phone})${rider.vehicleNumber ? `, ${rider.vehicleType} ${rider.vehicleNumber}` : ""}`],
      ["Customer", `${order.shippingAddress.name} (${order.shippingAddress.phone})`],
      ["Address", formatAddress(order.shippingAddress)],
      ["Collect", collectText(order)],
    ],
  };
}

export type StatusContext = { riderName?: string; riderPhone?: string; coinsEarned: number; reason?: string | null; pickupCode?: string | null; shopName?: string | null };

/** Customer copy per status. PLACED and RIDER_ASSIGNED have emails of their own above. */
export const orderStatusCopy: Partial<Record<OrderStatus, { title: string; message: (ctx: StatusContext) => string }>> = {
  CONFIRMED: { title: "Order confirmed", message: () => "The shop has confirmed your order and is preparing it." },
  PACKED: { title: "Order packed", message: () => "Your order is packed and will be handed to a delivery partner soon." },
  READY_FOR_PICKUP: { title: "Ready for pickup", message: ({ pickupCode, shopName }) => `Your order is ready at ${shopName ?? "the shop"}. Show code ${pickupCode ?? ""} at the counter.` },
  OUT_FOR_DELIVERY: { title: "Out for delivery", message: ({ riderName, riderPhone }) => (riderName ? `Your order is on its way with ${riderName} (${riderPhone}).` : "Your order is on its way.") },
  DELIVERED: { title: "Delivered", message: ({ coinsEarned }) => (coinsEarned > 0 ? `Your order was delivered. You earned ${coinsEarned} GroLo Coins!` : "Your order was delivered.") },
  CANCELLED: { title: "Order cancelled", message: ({ reason }) => `Your order has been cancelled.${reason ? ` Reason: ${reason}` : ""}` },
  RETURNED: { title: "Return completed", message: () => "Your return is complete." },
  RETURN_REJECTED: { title: "Return request declined", message: ({ reason }) => `Your return request was declined.${reason ? ` ${reason}` : ""}` },
};

export function orderStatus(order: NotifyOrder, status: OrderStatus, title: string, message: string): EmailContent {
  return {
    template: `order_${status.toLowerCase()}`,
    subject: `${title}: ${order.orderNumber}`,
    heading: title,
    greeting: `Hi ${order.user.name},`,
    lines: [message],
    details: [
      ["Order ID", order.orderNumber],
      ["Items", itemsText(order.items)],
      ["Amount", status === "CANCELLED" || status === "RETURNED" ? formatINR(order.payable) : status === "DELIVERED" ? `${formatINR(order.payable)}, paid` : amountText(order)],
    ],
  };
}

export function orderCancelledVendor(order: NotifyOrder, reason: string | null | undefined, portalUrl: string): EmailContent {
  return {
    template: "order_cancelled_vendor",
    subject: `Order ${order.orderNumber} was cancelled`,
    heading: `Order ${order.orderNumber} was cancelled`,
    lines: ["Please stop preparing this order. The stock is back in your shop."],
    details: [
      ["Customer", `${order.shippingAddress.name} (${order.shippingAddress.phone})`],
      ["Items", itemsText(order.items)],
      ["Reason", reason],
    ],
    action: { label: "Open the order", url: portalUrl },
  };
}

export type ReturnNotice = {
  orderNumber: string;
  customerName: string;
  customerPhone: string | null;
  code: string;
  items: { productName: string; variantLabel: string; quantity: number }[];
  reason: string;
  note: string | null;
  comeBy: string;
  shopName: string;
  shopAddress: string;
  status: "OPEN" | "REPLACED" | "REFUNDED" | "REJECTED" | "LAPSED" | "CANCELLED";
  refundAmount: number;
  membershipBack: number;
  coinsBack: number;
  refundMode: "CASH" | "ONLINE" | null;
  refundReference: string | null;
  rejectReason: string | null;
};

export function returnOpenedCustomer(notice: ReturnNotice): EmailContent {
  return {
    template: "return_opened",
    subject: `Bring your return to the shop: ${notice.orderNumber}`,
    heading: "Bring the item to the shop",
    greeting: `Hi ${notice.customerName},`,
    lines: [`Bring it to ${notice.shopName} by ${notice.comeBy} and show this code. The shop checks the item first, then gives you a new one or your money back.`],
    code: notice.code,
    details: [
      ["Order ID", notice.orderNumber],
      ["Items", itemsText(notice.items)],
      ["Shop", notice.shopAddress],
    ],
    closing: ["If you do not come by then, the return closes by itself."],
  };
}

export function returnRequestedVendor(notice: ReturnNotice, portalUrl: string): EmailContent {
  return {
    template: "return_requested_vendor",
    subject: `Return requested for ${notice.orderNumber}`,
    heading: "A customer will bring goods back",
    lines: [`They should come by ${notice.comeBy}. Ask for their return code and check the item before you accept it.`],
    details: [
      ["Order ID", notice.orderNumber],
      ["Customer", `${notice.customerName}${notice.customerPhone ? ` (${notice.customerPhone})` : ""}`],
      ["Items", itemsText(notice.items)],
      ["Reason", [notice.reason, notice.note].filter(Boolean).join(": ")],
    ],
    action: { label: "Open the return", url: portalUrl },
  };
}

/** One line on how a return ended, for the in-app notification and the email. */
export function returnResult(notice: ReturnNotice): { title: string; message: string } {
  if (notice.status === "REPLACED") return { title: "Item replaced", message: `${notice.shopName} gave you a new item.` };
  if (notice.status === "REJECTED") return { title: "Return refused", message: `${notice.shopName} checked the item and refused the return.${notice.rejectReason ? ` Reason: ${notice.rejectReason}` : ""}` };
  if (notice.status === "LAPSED") return { title: "Return closed", message: `The item was not brought to ${notice.shopName} in time, so the return is closed.` };
  const parts = [
    notice.refundAmount > 0 ? `${formatINR(notice.refundAmount)} ${notice.refundMode === "ONLINE" ? `by UPI${notice.refundReference ? ` (ref ${notice.refundReference})` : ""}` : "in cash"}` : null,
    notice.membershipBack > 0 ? `${formatINR(notice.membershipBack)} to your membership` : null,
    notice.coinsBack > 0 ? `${notice.coinsBack} GroLo Coins` : null,
  ].filter(Boolean);
  return { title: "Refund given", message: `${notice.shopName} accepted your return${parts.length > 0 ? ` and gave back ${parts.join(", ")}` : ""}.` };
}

export function returnClosedCustomer(notice: ReturnNotice): EmailContent {
  const { title, message } = returnResult(notice);
  return {
    template: `return_${notice.status.toLowerCase()}`,
    subject: `${title}: ${notice.orderNumber}`,
    heading: title,
    greeting: `Hi ${notice.customerName},`,
    lines: [message],
    details: [
      ["Order ID", notice.orderNumber],
      ["Items", itemsText(notice.items)],
    ],
  };
}

export function upiClaimedVendor(orderNumber: string, amount: number, reference?: string): EmailContent {
  return {
    template: "pickup_upi_claimed",
    subject: `UPI payment for order ${orderNumber}`,
    heading: `Check ${formatINR(amount)} arrived in your UPI`,
    lines: [`The customer says they paid for order ${orderNumber}${reference ? ` (ref ${reference})` : ""}.`, "Confirm it on the order once the money shows in your account."],
  };
}

export function pickupReminder(orderNumber: string, message: string): EmailContent {
  return { template: "pickup_reminder", subject: `Your order ${orderNumber} is waiting`, heading: "Your pickup is waiting", lines: [message] };
}

export function pickupOverdueVendor(orderNumber: string): EmailContent {
  return {
    template: "pickup_overdue",
    subject: `Paid pickup ${orderNumber} not collected`,
    heading: "Please deliver this order",
    lines: [`Order ${orderNumber} is paid but was not collected. Assign a delivery partner from the order page.`],
  };
}

import { formatINR } from "../../shared/utils/money.js";

export type ShippingAddress = {
  name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  lat?: number | null;
  lng?: number | null;
};

export type NotifyOrder = {
  orderNumber: string;
  payable: number;
  /** Already paid from a shop membership; the rider collects only the rest. */
  membershipUsed?: number;
  paymentMethod: "COD" | "UPI_ON_DELIVERY" | "PAY_AT_SHOP" | "UPI_TO_SHOP";
  shippingAddress: ShippingAddress;
  items: { productName: string; variantLabel: string; quantity: number; lineTotal: number }[];
  user: { name: string; email: string; phone: string | null };
};

export type NotifyRider = {
  name: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  vehicleType: string;
  vehicleNumber: string | null;
};

export type Rendered = { subject: string; text: string; html: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function formatAddress(a: ShippingAddress): string {
  return [a.line1, a.line2, a.landmark ? `Near ${a.landmark}` : null, `${a.city}, ${a.state} - ${a.pincode}`]
    .filter(Boolean)
    .join(", ");
}

/** A tap-to-open map of the delivery point, when the order captured coordinates. */
function mapLine(a: ShippingAddress): string | null {
  return typeof a.lat === "number" && typeof a.lng === "number"
    ? `Map: https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`
    : null;
}

function itemsText(order: NotifyOrder): string {
  return order.items
    .map((item) => `• ${item.productName}${item.variantLabel !== "Default" ? ` (${item.variantLabel})` : ""} × ${item.quantity}`)
    .join("\n");
}

function amountLine(order: NotifyOrder): string {
  const method = { COD: "Cash on Delivery", UPI_ON_DELIVERY: "UPI on Delivery", PAY_AT_SHOP: "Pay at the shop (pickup)", UPI_TO_SHOP: "UPI to the shop" }[order.paymentMethod];
  const member = order.membershipUsed ?? 0;
  if (member <= 0) return `${formatINR(order.payable)} (${method})`;
  const due = order.payable - member;
  return due > 0 ? `${formatINR(due)} (${method}); ${formatINR(member)} paid from membership` : `${formatINR(order.payable)}, paid from membership`;
}

/** Wraps plain text lines in the branded email shell. */
function layout(storeName: string, heading: string, lines: string[]): string {
  const body = lines
    .map((line) => `<p style="margin:0 0 12px;white-space:pre-line">${escapeHtml(line)}</p>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#F0F6FC;font-family:Arial,Helvetica,sans-serif;color:#0B1F33">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #C8D9EB;border-radius:14px;overflow:hidden">
<tr><td style="background:#0B3D6B;color:#ffffff;padding:18px 24px;font-size:20px;font-weight:800">${escapeHtml(storeName)}</td></tr>
<tr><td style="padding:24px"><h1 style="font-size:18px;margin:0 0 16px">${escapeHtml(heading)}</h1>${body}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #C8D9EB;font-size:12px;color:#4A6380">This is an automated message from ${escapeHtml(storeName)}.</td></tr>
</table></td></tr></table></body></html>`;
}

function render(storeName: string, subject: string, heading: string, lines: string[]): Rendered {
  return { subject, text: [heading, ...lines].join("\n\n"), html: layout(storeName, heading, lines) };
}

export const templates = {
  /** Plain branded message for vendor, support, chat and subscription notices. */
  notice(store: string, subject: string, heading: string, lines: (string | null | undefined)[]): Rendered {
    return render(store, subject, heading, lines.filter((line): line is string => Boolean(line)));
  },

  orderPlacedVendor(store: string, order: NotifyOrder, shopName: string): Rendered {
    return render(store, `New order ${order.orderNumber} for ${shopName}`, `New order ${order.orderNumber}`, [
      `Customer: ${order.shippingAddress.name} (${order.shippingAddress.phone})`,
      itemsText(order),
      `Amount: ${amountLine(order)}`,
      `Address: ${formatAddress(order.shippingAddress)}`,
      mapLine(order.shippingAddress) ?? "",
      "Confirm and pack it from your vendor portal, then assign one of your delivery partners.",
    ].filter(Boolean));
  },

  orderPlacedCustomer(store: string, order: NotifyOrder): Rendered {
    return render(store, `Order ${order.orderNumber} placed`, `Thanks for your order, ${order.user.name}!`, [
      `Order ID: ${order.orderNumber}`,
      itemsText(order),
      `Amount: ${amountLine(order)}`,
      `Delivering to: ${formatAddress(order.shippingAddress)}`,
      "We'll message you with your delivery partner's name and number once the order is on its way.",
    ]);
  },

  orderPlacedAdmin(store: string, order: NotifyOrder): Rendered {
    return render(store, `New order ${order.orderNumber}`, `New order ${order.orderNumber}`, [
      `Customer: ${order.user.name} (${order.shippingAddress.phone})`,
      itemsText(order),
      `Amount: ${amountLine(order)}`,
      `Address: ${formatAddress(order.shippingAddress)}`,
    ]);
  },

  riderAssignedCustomer(store: string, order: NotifyOrder, rider: NotifyRider): Rendered {
    return render(
      store,
      `Delivery partner assigned for ${order.orderNumber}`,
      `Your order ${order.orderNumber} has a delivery partner`,
      [
        `Delivery partner: ${rider.name}`,
        `Phone: ${rider.phone}`,
        `Amount to pay at delivery: ${amountLine(order)}`,
        "You can call or WhatsApp your delivery partner directly for any delivery questions.",
      ],
    );
  },

  riderAssignedRider(store: string, order: NotifyOrder, rider: NotifyRider): Rendered {
    const a = order.shippingAddress;
    return render(store, `New delivery: ${order.orderNumber}`, `Hi ${rider.name}, new delivery assigned`, [
      `Order ID: ${order.orderNumber}`,
      `Customer: ${a.name}`,
      `Customer phone: ${a.phone}`,
      `Address: ${formatAddress(a)}`,
      mapLine(a),
      `Items:\n${itemsText(order)}`,
      `Collect: ${amountLine(order)}`,
      "Call the customer before you leave to confirm they are home.",
    ].filter((line): line is string => line !== null));
  },

  riderAssignedAdmin(store: string, order: NotifyOrder, rider: NotifyRider): Rendered {
    return render(store, `Rider assigned: ${order.orderNumber}`, `Rider assigned to ${order.orderNumber}`, [
      `Rider: ${rider.name} (${rider.phone})${rider.vehicleNumber ? `, ${rider.vehicleType} ${rider.vehicleNumber}` : ""}`,
      `Customer: ${order.shippingAddress.name} (${order.shippingAddress.phone})`,
      `Address: ${formatAddress(order.shippingAddress)}`,
      `Collect: ${amountLine(order)}`,
    ]);
  },

  orderStatusCustomer(store: string, order: NotifyOrder, title: string, message: string): Rendered {
    return render(store, `${title} · ${order.orderNumber}`, title, [`Order ID: ${order.orderNumber}`, message]);
  },

  passwordResetOtp(store: string, name: string, otp: string): Rendered {
    return render(store, `Your ${store} password reset code`, `Hi ${name}, reset your password`, [
      `Your one-time code is: ${otp}`,
      "It expires in 10 minutes. If you didn't request this, you can ignore this email.",
    ]);
  },
};

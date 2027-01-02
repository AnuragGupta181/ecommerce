/**
 * What one email says. Templates return this and nothing else: `render.ts` turns it into the
 * branded HTML and the plain-text version, so the design lives in one place.
 */
export type EmailContent = {
  /** Name in the delivery log (`NotificationLog.template`). Tests and the admin log filter use it. */
  template: string;
  subject: string;
  heading: string;
  greeting?: string;
  lines?: (string | null | undefined)[];
  /** One-time code, shown large on its own. */
  code?: string;
  /** Label and value rows, such as order number and amount. Empty values are left out. */
  details?: [label: string, value: string | null | undefined][];
  /** Text under the details. */
  closing?: (string | null | undefined)[];
  action?: { label: string; url: string };
  /** Holds a code or a private link: subject and body stay out of the delivery log. */
  sensitive?: boolean;
};

export type Brand = { storeName: string; supportEmail: string };
export type Rendered = { subject: string; text: string; html: string };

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
  paymentMethod: "COD" | "UPI_ON_DELIVERY" | "PAY_AT_SHOP" | "UPI_TO_SHOP" | "ONLINE";
  paymentStatus?: string;
  fulfilment?: "DELIVERY" | "PICKUP";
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

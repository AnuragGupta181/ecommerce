/** Marketplace shapes returned by the backend (docs/API.md "Marketplace"). Money is integer paise; dates are ISO strings. */

import type { OrderDetail, OrderStatus, PaymentMethod, ShippingAddress, StockStatus } from "./types";

/** The platform's own shop: the pre-marketplace catalog, seeded as a vendor (backend/prisma/seed-vendors.ts). */
export const PLATFORM_SHOP_SLUG = "haat";

export type VendorStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type PayMethod = "CASH" | "UPI" | "OTHER";

/** How each part of a counter bill was paid, as printed on the receipt. */
export const PAYMENT_LABEL: Record<"CASH" | "UPI" | "COINS" | "OTHER" | "MEMBERSHIP", string> = { CASH: "Cash", UPI: "UPI", COINS: "Coins", OTHER: "Other", MEMBERSHIP: "Membership" };

export type Vendor = {
  id: string;
  slug: string;
  shopName: string;
  description: string;
  logoUrl: string | null;
  phone: string;
  email: string;
  address: string;
  gstin: string | null;
  pan: string | null;
  /** GST portal enrolment number, for a shop without a GSTIN. */
  gstEnrolmentNo: string | null;
  idProofType: string | null;
  idProofNumber: string | null;
  idProofUrl: string | null;
  status: VendorStatus;
  rejectionReason: string | null;
  commissionBps: number;
  payoutUpi: string | null;
  payoutDetails: string | null;
  subscriptionsEnabled: boolean;
  /** First warning this many days before a batch expires. */
  expiryAlertDays: number;
  gstScheme: GstScheme;
  billPrefix: string | null;
  /** UPI id for counter QR codes; payoutUpi is used when empty. */
  counterUpi: string | null;
  /** Whether the owner has set a PIN for staff approvals. */
  pinSet?: boolean;
  staffMaxDiscountBps: number;
  counterReturnDays: number;
  approvedAt: string | null;
  createdAt: string;
};

export type VendorRow = Vendor & { branchCount: number; orderCount: number; planCount: number };

/** The `shop` object used everywhere a branch is shown to someone. */
export type ShopCard = {
  branchId: string;
  branchName: string;
  vendorId: string;
  vendorSlug: string;
  vendorName: string;
  logoUrl: string | null;
  isOpen: boolean;
  statusMessage: string | null;
  distanceKm: number | null;
  deliveryFee: number;
  freeDeliveryAbove: number | null;
  deliverable: boolean;
};

export type VendorMember = { id: string; name: string; email: string; phone: string | null; vendorRole: "OWNER" | "STAFF"; isBlocked: boolean; createdAt?: string };

export type AdminVendorDetail = Vendor & {
  members: VendorMember[];
  branches: (ShopCard & { address: string; city: string; lat: number; lng: number })[];
  stats: { orders: number; listings: number; openTickets: number; deliveredSales: number; commissionEarned: number; vendorEarnings: number };
};

export type Branch = ShopCard & {
  id: string;
  name: string;
  lat: number;
  lng: number;
  isActive: boolean;
  isOnline: boolean;
  offlineMessage: string | null;
  opensAt: string | null;
  closesAt: string | null;
  deliveryRadiusKm: number;
  deliveryRatePerKm: number;
  minDeliveryFee: number;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  phone?: string | null;
  email?: string | null;
  vendor: { id: string; slug: string; shopName: string; status: VendorStatus; logoUrl: string | null };
  listingCount: number;
  orderCount: number;
};

export type BranchInput = {
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  phone: string | null;
  deliveryRadiusKm: number;
  deliveryRatePerKm: number;
  minDeliveryFee: number;
  freeDeliveryAbove: number | null;
  opensAt: string | null;
  closesAt: string | null;
};

export type VendorProfileInput = {
  shopName: string;
  description: string;
  logoUrl: string | null;
  phone: string;
  email: string;
  address: string;
  gstin: string | null;
  pan?: string | null;
  gstEnrolmentNo?: string | null;
  payoutUpi: string | null;
  payoutDetails: string | null;
  subscriptionsEnabled?: boolean;
  expiryAlertDays?: number;
  gstScheme?: GstScheme;
  billPrefix?: string | null;
  counterUpi?: string | null;
  staffMaxDiscountBps?: number;
  counterReturnDays?: number;
};

/** REGULAR: tax invoice with GST; COMPOSITION: bill of supply; UNREGISTERED: plain bill. */
export type GstScheme = "REGULAR" | "COMPOSITION" | "UNREGISTERED";
export const GST_SCHEME_LABEL: Record<GstScheme, string> = { REGULAR: "Registered (regular GST)", COMPOSITION: "Composition scheme", UNREGISTERED: "Not registered" };

export type VendorExtra = { id: string; name: string; price: number; gstRateBps: number; hsnCode: string | null; isActive: boolean; sortOrder: number };

export type VendorDashboard = {
  shop: { shopName: string; status: VendorStatus; rejectionReason: string | null; subscriptionsEnabled: boolean; commissionBps: number };
  today: { date: string; newOrders: number; toConfirm: number; toPack: number; toDispatch: number; outForDelivery: number; openReturns: number; dropsScheduled: number; dropsDelivered: number };
  period: { days: number; ordersDelivered: number; sales: number; earnings: number; commission: number };
  stock: ListingSummary;
  unreadMessages: number;
  openTickets: number;
  activeSubscribers: number;
  recentOrders: { id: string; orderNumber: string; status: OrderStatus; payable: number; createdAt: string; customer: string }[];
  series: { date: string; revenue: number; orders: number }[];
};

// ───────── listings (a shop's stock) ─────────

export type Listing = {
  id: string;
  price: number;
  mrp: number;
  /** A batch with its own price is next to sell; customers see this. */
  offer: { price: number; mrp: number; quantity: number } | null;
  costPrice?: number | null;
  stock: number;
  lowStockThreshold: number;
  isAvailable: boolean;
  /** The shop's own code for goods without a printed barcode. */
  barcode: string | null;
  status: StockStatus;
  updatedAt: string;
  branch: { id: string; name: string };
  vendor: { id: string; slug: string; shopName: string };
  /** WEIGHT: stock is grams, prices per kg, counter-only. */
  variant: { id: string; sku: string; label: string; unit: "PIECE" | "WEIGHT" };
  product: { id: string; name: string; slug: string; isActive: boolean; category: string; imageUrl: string | null; ownedByVendor: boolean };
};

export type ListingSummary = {
  lowStock: number;
  outOfStock: number;
  /** On sale. */
  totalUnits: number;
  /** Received but held off sale. */
  heldUnits: number;
  /** Loose goods on sale, in grams. */
  looseGrams: number;
  /** On sale and held, at each batch's cost (selling price where a batch has none). */
  stockValue: number;
};

export type ListingMovement = {
  id: string;
  type: "IN" | "OUT" | "SET" | "SALE" | "CANCEL" | "RETURN" | "SUBSCRIPTION" | "COUNTER_SALE" | "HOLD" | "RELEASE" | "EXPIRE" | "WRITE_OFF" | "RECALL";
  /** Change to sellable stock. */
  quantity: number;
  stockAfter: number;
  batchId: string | null;
  /** Change to the batch's units; differs from `quantity` for HOLD/RELEASE and returns into a held batch. */
  batchDelta: number | null;
  reason: string | null;
  createdAt: string;
};

export type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  category: { name: string };
  imageUrl: string | null;
  ownedByMe: boolean;
  variants: { id: string; sku: string; label: string; mrp: number; price: number; listedAt: string[]; listedHere: boolean }[];
};

// ───────── orders, riders, counter ─────────

export type MarketplaceOrderDetail = OrderDetail & {
  distanceKm: number | null;
  commissionBps: number;
  commissionAmount: number;
  vendorEarning: number;
  invoiceNumber: string | null;
  vendor: { id: string; shopName: string; phone: string; email: string } | null;
  branch: { id: string; name: string; address: string } | null;
};

export type CounterSaleRow = {
  id: string;
  number: string;
  customerName: string | null;
  customerPhone: string | null;
  total: number;
  method: PayMethod;
  createdAt: string;
  itemCount: number;
  returnedTotal: number;
  offline: boolean;
};

/** The counter's numbers for a period (backend posSummary). */
export type PosSummary = {
  counter: { bills: number; sales: number; itemsGross: number; discounts: number; extras: number; gst: number; coinsUsed: number; coinsEarned: number; byPayment: Partial<Record<"CASH" | "UPI" | "COINS" | "OTHER" | "MEMBERSHIP", number>> };
  returns: { count: number; refunded: number; gst: number };
  pickups: { count: number; value: number };
  online: { count: number; value: number };
  netSales: number;
  topItems: { product: string; unit: "PIECE" | "WEIGHT"; quantity: number; sales: number }[];
};

export type ReturnableBill = {
  sale: { id: string; number: string; createdAt: string; total: number; returnedTotal: number; customerName: string | null; customerPhone: string | null };
  lines: { saleItemId: string; productName: string; variantLabel: string; unit: "PIECE" | "WEIGHT"; quantity: number; lineTotal: number; returned: number; refunded: number; returnable: number }[];
};

export type RefundMode = "CASH" | "UPI" | "COINS" | "EXCHANGE";

export type CreditNote = {
  id: string;
  number: string;
  reason: string;
  refundMode: RefundMode;
  refundTotal: number;
  taxable: number;
  cgst: number;
  sgst: number;
  coinsReversed: number;
  createdAt: string;
  sale: { number: string; createdAt: string; customerName: string | null; customerPhone: string | null } | null;
  vendor: { shopName: string; address: string; phone: string; gstin: string | null; gstScheme: GstScheme } | null;
  items: { id: string; productName: string; variantLabel: string; unit: "PIECE" | "WEIGHT"; quantity: number; amount: number; taxable: number; tax: number }[];
};

export type CounterShift = {
  id: string;
  branchId: string;
  series: string | null;
  openedAt: string;
  openingCash: number;
  closedAt: string | null;
  expected: (ShiftTakings & { bills: number; returns: number; pickups: number }) | null;
  expectedCash: number | null;
  countedCash: number | null;
  difference: number | null;
  note: string | null;
  live: (ShiftTakings & { bills: number; returns: number; pickups: number }) | null;
};

type ShiftTakings = { cash: number; upi: number; coins: number; other: number; refundsCash: number; refundsOther: number; expectedCash: number };

// ───────── chat ─────────

export type Conversation = {
  id: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unread: number;
  vendor: { id: string; shopName: string; slug: string; logoUrl: string | null };
  customer: { id: string; name: string; phone: string | null };
};

export type ChatMessage = {
  id: string;
  body: string;
  senderRole: "CUSTOMER" | "VENDOR" | "SYSTEM";
  mine: boolean;
  createdAt: string;
  order: { id: string; orderNumber: string } | null;
};

// ───────── subscriptions ─────────

export type Period = "WEEKLY" | "MONTHLY";
export type DeliveryFeeMode = "PER_DELIVERY" | "PER_PERIOD";
export type PlanPrice = { period: Period; pricePerDelivery: number; deliveryFee: number; deliveryFeeMode: DeliveryFeeMode };

export type Plan = {
  id: string;
  name: string;
  description: string;
  quantityPerDelivery: number;
  slots: string[];
  capacity: number | null;
  isActive: boolean;
  createdAt: string;
  prices: PlanPrice[];
  listingId?: string;
  product: { id: string; name: string; slug: string; variantLabel: string; imageUrl: string | null; regularPrice: number };
  shop: ShopCard;
  activeSubscribers: number;
  isFull: boolean;
};

export type PlanInput = {
  listingId: string;
  name: string;
  description: string;
  quantityPerDelivery: number;
  slots: string[];
  capacity: number | null;
  isActive: boolean;
  prices: PlanPrice[];
};

export type SubscriptionStatus = "ACTIVE" | "CANCELLED" | "COMPLETED";
export type DeliveryStatus = "SCHEDULED" | "SKIPPED" | "DELIVERED" | "MISSED" | "CANCELLED";

export type SubscriptionRow = {
  id: string;
  number: string;
  status: SubscriptionStatus;
  period: Period;
  startDate: string;
  endDate: string;
  slot: string | null;
  quantity: number;
  customer: { name: string; phone: string | null };
  plan: { name: string };
  rider: { id: string; name: string } | null;
  balance: number;
  dueNow: number;
};

export type Ledger = {
  charged: number;
  paid: number;
  balance: number;
  expectedTotal: number;
  dueNow: number;
  instalments: { sequence: number; dueDate: string; amount: number; status: string }[];
};

export type SubscriptionDetail = {
  id: string;
  number: string;
  status: SubscriptionStatus;
  period: Period;
  startDate: string;
  endDate: string;
  weekdays: string[];
  slot: string | null;
  quantity: number;
  pricePerDelivery: number;
  deliveryFee: number;
  deliveryFeeMode: DeliveryFeeMode;
  paymentPlan: "UPFRONT" | "TWO_INSTALMENTS" | "END_OF_PERIOD";
  shippingAddress: ShippingAddress;
  cancelReason: string | null;
  plan: { id: string; name: string };
  product: { name: string; variantLabel: string; imageUrl: string | null };
  rider: { id: string; name: string; phone: string } | null;
  customer: { id: string; name: string; email: string; phone: string | null };
  deliveries: { id: string; date: string; status: DeliveryStatus; quantity: number; amount: number; deliveredAt: string | null; note: string | null }[];
  pauses: { id: string; fromDate: string; toDate: string }[];
  payments: { id: string; receiptNumber: string; amount: number; method: PayMethod; note: string | null; paidAt: string }[];
  ledger: Ledger;
};

export type DeliveryDay = {
  date: string;
  deliveries: {
    id: string;
    date: string;
    status: DeliveryStatus;
    quantity: number;
    amount: number;
    deliveredAt: string | null;
    note: string | null;
    slot: string | null;
    subscription: { id: string; number: string };
    customer: { name: string; phone: string | null };
    address: string;
    mapUrl: string | null;
    product: string;
    planName: string;
    rider: { id: string; name: string } | null;
  }[];
  toLoad: { product: string; quantity: number }[];
  counts: { scheduled: number; delivered: number; missed: number };
};

export type RiderSchedule = {
  rider: { name: string; shop: string | null; shopPhone: string | null };
  date: string;
  today: DeliveryDay["deliveries"];
  month: { date: string; drops: number; units: number }[];
  orders: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    payable: number;
    paymentMethod: PaymentMethod;
    shippingAddress: ShippingAddress;
    items: { productName: string; quantity: number }[];
    /** Null when the customer already paid (a prepaid pickup now delivered). */
    collect: string | null;
  }[];
};

// ───────── tickets ─────────

export type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type TicketLevel = "MINOR" | "MAJOR";

export type TicketRow = {
  id: string;
  number: string;
  category: string;
  level: TicketLevel;
  subject: string;
  status: TicketStatus;
  lastMessageAt: string;
  createdAt: string;
  user: { name: string };
  vendor?: { shopName: string } | null;
  order: { orderNumber: string } | null;
  messageCount: number;
};

export type TicketDetail = Omit<TicketRow, "user" | "order" | "messageCount"> & {
  vendor?: { id?: string; shopName: string } | null;
  messages: { id: string; authorRole: "CUSTOMER" | "VENDOR" | "ADMIN" | "SYSTEM"; body: string; createdAt: string; mine: boolean }[];
  context: {
    customer: { id: string; name: string; email: string; phone: string | null; createdAt: string; isBlocked: boolean; deliveredOrders: number; totalSpent: number };
    recentOrders: { id: string; orderNumber: string; status: OrderStatus; payable: number; createdAt: string }[];
    order: {
      id: string;
      orderNumber: string;
      status: OrderStatus;
      payable: number;
      paymentMethod: PaymentMethod;
      createdAt: string;
      deliveredAt: string | null;
      shop: string | null;
      items: { productName: string; variantLabel: string; quantity: number; price: number; lineTotal: number; imageUrl: string | null }[];
      rider: { name: string; phone: string } | null;
    } | null;
    subscription: { id: string; number: string; status: SubscriptionStatus; planName?: string } | null;
  };
  handledBy: "SHOP" | "PLATFORM";
};

// ───────── payouts ─────────

export type PayoutRow = {
  id: string;
  number: string;
  periodFrom: string;
  periodTo: string;
  orderCount: number;
  deliveryCount: number;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  status: "PENDING" | "PAID";
  reference: string | null;
  paidAt: string | null;
  createdAt: string;
  vendor?: { id: string; shopName: string };
};

export type SettlementPreview = {
  orderCount: number;
  deliveryCount: number;
  grossAmount: number;
  commissionAmount: number;
  vendorEarning: number;
  collectedByVendor: number;
  netAmount: number;
  orders: { id: string; orderNumber: string; deliveredAt: string; payable: number; commissionAmount: number; vendorEarning: number }[];
  drops: { id: string; date: string; goodsAmount: number; deliveryFee: number; subscription: { number: string } }[];
};

// ───────── platform ─────────

export type AdminAccount = { id: string; name: string; email: string; phone: string | null; isSuperAdmin: boolean; isBlocked: boolean; createdAt: string };

export type AuditEntry = {
  id: string;
  actorRole: string | null;
  vendorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  data: unknown;
  createdAt: string;
  actor: { name: string; email: string } | null;
};

export type BatchStatus = "ACTIVE" | "ON_HOLD" | "EXPIRED" | "RECALLED";

/** One delivery of a listing's goods (backend StockBatch). Dates are YYYY-MM-DD. */
export type StockBatch = {
  id: string;
  batchNo: string | null;
  mfgDate: string | null;
  expiryDate: string | null;
  isExpired: boolean;
  costPrice?: number | null;
  mrp: number | null;
  salePrice: number | null;
  qtyReceived: number;
  qtyLeft: number;
  status: BatchStatus;
  supplier: string | null;
  invoiceNo: string | null;
  note: string | null;
  receivedAt: string;
};

export type ExpiringBatch = StockBatch & { daysLeft: number; listingId: string; branch: { id: string; name: string }; product: string; sku: string };

export type BatchOrder = { orderId: string; orderNumber: string; status: string; placedAt: string; customer: string; phone: string | null; quantity: number };

export type BatchReceiveInput = {
  quantity: number;
  batchNo?: string;
  mfgDate?: string;
  expiryDate?: string;
  costPrice?: number;
  mrp?: number;
  salePrice?: number;
  supplier?: string;
  invoiceNo?: string;
  note?: string;
  hold: boolean;
};


// ───────────────────────── counter POS ─────────────────────────

/** One sellable item in the counter catalog (backend posCatalog). */
export type PosItem = {
  listingId: string;
  productName: string;
  variantLabel: string;
  sku: string;
  /** Scan codes: the shop's own, the printed barcode, the SKU. */
  codes: string[];
  unit: "PIECE" | "WEIGHT";
  price: number;
  mrp: number;
  stock: number;
  gstRateBps: number;
  hsnCode: string | null;
  /** Perishable: stock in needs an expiry date. */
  tracksExpiry: boolean;
  /** The listing's default cost, prefilled on stock in. */
  costPrice: number | null;
  imageUrl: string | null;
};

export type PriceTierView = { quantity: number; price: number; mrp: number };

/** The server-priced bill for the bag on screen; the counter shows only these numbers. */
export type CounterQuote = {
  gstScheme: GstScheme;
  lines: {
    key: string;
    listingId: string;
    unit: "PIECE" | "WEIGHT";
    productName: string;
    variantLabel: string;
    quantity: number;
    parts: PriceTierView[];
    gross: number;
    mrpTotal: number;
    lineDiscount: number;
    billDiscount: number;
    total: number;
    error: string | null;
  }[];
  extras: { key: string; extraId: string; name: string; total: number }[];
  itemsGross: number;
  itemsMrp: number;
  lineDiscount: number;
  billDiscount: number;
  extrasTotal: number;
  taxable: number;
  cgst: number;
  sgst: number;
  roundOff: number;
  total: number;
  savings: number;
  hasErrors: boolean;
};

export type CounterBillItem = {
  id: string;
  kind: "ITEM" | "EXTRA";
  unit: "PIECE" | "WEIGHT";
  productName: string;
  variantLabel: string;
  hsnCode: string | null;
  gstRateBps: number;
  price: number;
  mrp: number | null;
  tiers: PriceTierView[];
  discount: number;
  taxable: number;
  tax: number;
  quantity: number;
  lineTotal: number;
};

export type CounterBill = {
  id: string;
  number: string;
  createdAt: string;
  customerName: string | null;
  customerPhone: string | null;
  gstScheme: GstScheme;
  itemsGross: number;
  itemsMrp: number;
  lineDiscount: number;
  billDiscount: number;
  extrasTotal: number;
  taxable: number;
  cgst: number;
  sgst: number;
  roundOff: number;
  total: number;
  cashTendered: number | null;
  changeDue: number | null;
  coinsUsed: number;
  coinsEarned: number;
  items: CounterBillItem[];
  payments: { id: string; mode: "CASH" | "UPI" | "COINS" | "OTHER" | "MEMBERSHIP"; amount: number; reference: string | null }[];
  vendor: { shopName: string; address: string; phone: string; gstin: string | null; gstScheme: GstScheme };
  branch: { name: string; address: string; city: string; pincode: string } | null;
  returnedTotal?: number;
  returns?: { id: string; number: string; refundTotal: number; refundMode: RefundMode; createdAt: string }[];
};

export type CounterBillInput = {
  branchId: string;
  items: { listingId: string; quantity: number; price?: number; discount?: { type: "FLAT" | "PERCENT"; value: number } }[];
  extras: { extraId: string; quantity: number }[];
  billDiscount?: { type: "FLAT" | "PERCENT"; value: number };
};

/** Shapes returned by the backend (see docs/API.md). Money fields are integer paise; dates are ISO strings. */
import type { ReturnPolicy, ReturnReason, ReturnStatus } from "./returns";

export type Role = "CUSTOMER" | "ADMIN" | "VENDOR";

export const ORDER_STATUSES = [
  "PLACED",
  "CONFIRMED",
  "PACKED",
  "RIDER_ASSIGNED",
  "OUT_FOR_DELIVERY",
  "READY_FOR_PICKUP",
  "DELIVERED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
  "RETURN_REJECTED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type PageMeta = { page: number; limit: number; total: number; totalPages: number };
export type Paginated<T> = { items: T[]; meta: PageMeta };

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  avatarUrl: string | null;
  vendorId?: string | null;
  vendorRole?: "OWNER" | "STAFF" | null;
  isSuperAdmin?: boolean;
};
export type Session = { user: SessionUser; accessToken: string; refreshToken: string };

// ───────── dashboard ─────────

export type Kpi = { value: number; change: number | null };
export type Dashboard = {
  rangeDays: number;
  kpis: {
    revenue: Kpi;
    orders: Kpi;
    averageOrderValue: Kpi;
    newCustomers: Kpi;
    revenueToday: number;
    ordersToday: number;
    pendingOrders: number;
    lowStock: number;
    outOfStock: number;
  };
  series: { date: string; revenue: number; orders: number }[];
  statusBreakdown: { status: OrderStatus; count: number }[];
  topProducts: { productId: string; name: string; quantity: number; revenue: number }[];
  recentOrders: { id: string; orderNumber: string; status: OrderStatus; payable: number; createdAt: string; customer: string }[];
};

// ───────── catalog ─────────

export type Category = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Default GST for new products here; null = the parent's default, or none. */
  gstRateBps: number | null;
  hsnCode: string | null;
  /** null = the parent's rule, or the store's. */
  returnPolicy: ReturnPolicy | null;
  returnHours: number | null;
  parent: { id: string; name: string } | null;
  _count: { products: number; children: number };
};

export type Brand = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  isActive: boolean;
  _count: { products: number };
};

export type ProductRow = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  isFeatured: boolean;
  minPrice: number;
  minMrp: number;
  discountPercent: number;
  soldCount: number;
  ratingAvg: number;
  updatedAt: string;
  category: string;
  brand: string | null;
  imageUrl: string | null;
  variantCount: number;
  totalStock: number;
  tagStatus: SearchTagStatus;
  gstRateBps: number;
  hsnCode: string | null;
  gstStatus: GstStatus;
};

/** UNSET: nobody chose a rate. NEEDS_REVIEW: a shop chose it. CONFIRMED: checked by an admin. */
export type GstStatus = "UNSET" | "NEEDS_REVIEW" | "CONFIRMED";

/** Generated search tags (ADR 0007). Buckets are what the model writes; admins edit and lock them. */
export type SearchTagStatus = "PENDING" | "READY" | "FAILED";
export type TagBucket = "tagsEn" | "tagsHi" | "tagsHinglish" | "tagsLocal" | "synonyms" | "misspellings";

export type SearchTags = {
  productId: string;
  status: SearchTagStatus;
  attempts: number;
  lastError: string | null;
  provider: string | null;
  model: string | null;
  generatedAt: string | null;
  lockedBuckets: TagBucket[];
  buckets: Record<TagBucket, string[]>;
  /** False for a vendor looking at a product another shop or the platform created. */
  canEdit: boolean;
};

export type SearchStatus = {
  index: { driver: "typesense" | "memory" | "off"; ok: boolean; latencyMs: number | null };
  ai: { tags: boolean; embed: boolean };
  profiles: Record<SearchTagStatus, number> & { gaveUp: number };
  zeroResults: { term: string; count: number }[];
  trending: string[];
};

/** PIECE sells by the pack; WEIGHT is loose goods sold by the gram at the counter, priced per kg. */
export type SellUnit = "PIECE" | "WEIGHT";

export type Variant = {
  id: string;
  sku: string;
  barcode: string | null;
  unit: SellUnit;
  label: string;
  attributes: Record<string, string>;
  mrp: number;
  price: number;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
};

export type ProductDetail = {
  id: string;
  name: string;
  slug: string;
  description: string;
  highlights: string[];
  specs: { label: string; value: string }[];
  tags: string[];
  categoryId: string;
  brandId: string | null;
  isActive: boolean;
  isFeatured: boolean;
  /** Perishable: every shop batch must carry an expiry date. */
  tracksExpiry: boolean;
  /** null = the category's rule. */
  returnPolicy: ReturnPolicy | null;
  returnHours: number | null;
  /** Basis points (500 = 5%), GST included in prices. */
  gstRateBps: number;
  hsnCode: string | null;
  gstStatus: GstStatus;
  images: { id: string; url: string; alt: string | null }[];
  variants: Variant[];
};

export type VariantInput = Omit<Variant, "id"> & { id?: string };
export type ProductInput = Omit<ProductDetail, "id" | "images" | "variants" | "slug" | "gstRateBps" | "gstStatus"> & {
  /** Left out when nobody chose one yet; the product then stays on the "GST to check" list. */
  gstRateBps?: number;
  slug?: string;
  images: { url: string; alt?: string | null }[];
  variants: VariantInput[];
};

// ───────── inventory ─────────

export type StockStatus = "in" | "low" | "out";
export type InventoryRow = {
  id: string;
  sku: string;
  label: string;
  price: number;
  mrp: number;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
  updatedAt: string;
  status: StockStatus;
  product: { id: string; name: string; isActive: boolean; category: string };
  imageUrl: string | null;
};
export type InventorySummary = { lowStock: number; outOfStock: number; totalUnits: number };
export type StockMovement = {
  id: string;
  type: "IN" | "OUT" | "SET" | "SALE" | "CANCEL" | "RETURN";
  quantity: number;
  stockAfter: number;
  reason: string | null;
  orderId: string | null;
  createdAt: string;
};

// ───────── orders ─────────

export type PaymentMethod = "COD" | "UPI_ON_DELIVERY" | "PAY_AT_SHOP" | "UPI_TO_SHOP";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  COD: "Cash on delivery",
  UPI_ON_DELIVERY: "UPI on delivery",
  PAY_AT_SHOP: "Pay at shop (pickup)",
  UPI_TO_SHOP: "UPI to shop first",
};
export type PaymentStatus = "PENDING" | "PAID" | "REFUNDED";

export type OrderRow = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  payable: number;
  createdAt: string;
  user: { id: string; name: string; phone: string | null };
  rider: { id: string; name: string } | null;
  vendor?: { id: string; shopName: string } | null;
  branch?: { id: string; name: string } | null;
  itemCount: number;
};

export type ShippingAddress = {
  name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
};

export type NotificationLog = {
  id: string;
  channel: "EMAIL" | "WHATSAPP";
  recipientType: "CUSTOMER" | "RIDER" | "ADMIN";
  recipient: string;
  template: string;
  subject: string | null;
  body: string;
  status: "SENT" | "FAILED" | "SKIPPED";
  error: string | null;
  orderId: string | null;
  createdAt: string;
  order?: { orderNumber: string } | null;
};

export type OrderDetail = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** PICKUP: collected at the shop with the customer's code. */
  fulfilment: "DELIVERY" | "PICKUP";
  paymentClaimedAt: string | null;
  paymentReference: string | null;
  pickupOverdueAt: string | null;
  shippingAddress: ShippingAddress;
  itemsMrp: number;
  itemsTotal: number;
  couponCode: string | null;
  couponDiscount: number;
  coinsUsed: number;
  deliveryFee: number;
  payable: number;
  /** Paid from the customer's shop membership; the rest is collected by `paymentMethod`. */
  membershipUsed: number;
  coinsToEarn: number;
  coinsEarned: number;
  cancelReason: string | null;
  returnReason: string | null;
  returns: { id: string; code: string; status: ReturnStatus; reason: ReturnReason; refundAmount: number; createdAt: string; items: { orderItemId: string; quantity: number }[] }[];
  customerNote: string | null;
  adminNote: string | null;
  createdAt: string;
  deliveredAt: string | null;
  user: { id: string; name: string; email: string; phone: string | null };
  rider: Rider | null;
  items: {
    id: string;
    productId: string;
    productName: string;
    variantLabel: string;
    sku: string;
    imageUrl: string | null;
    mrp: number;
    price: number;
    /** Only shops see their own cost price. */
    costPrice?: number | null;
    quantity: number;
    lineTotal: number;
  }[];
  history: { id: string; status: OrderStatus; note: string | null; actorRole: string | null; createdAt: string }[];
  notificationLogs: NotificationLog[];
  allowedTransitions: OrderStatus[];
  canAssignRider: boolean;
  /** UPI to the shop first: the shop has not confirmed the money yet. */
  awaitingUpi: boolean;
  /** Out for delivery or waiting at the counter: a cancel can be marked as the customer refusing. */
  canMarkRefused: boolean;
  customerRisk: CustomerRisk;
  customerTags: CustomerTags | null;
  whatsappLinks: { customer: string; rider: string; admin: string | null } | null;
};

export const CUSTOMER_ACTIVITIES = ["NEW", "DAILY", "ACTIVE", "OCCASIONAL", "SLIPPING", "LOST"] as const;
export type CustomerActivity = (typeof CUSTOMER_ACTIVITIES)[number];

/** How a customer buys at a shop or on the platform (backend customer-tags.service). */
export type CustomerTags = { activity: CustomerActivity; vip: boolean; firstAt: string; lastAt: string; days30: number; spend90: number; visits90: number };

/** A row of the shop's Customers page. */
export type ShopCustomer = CustomerTags & {
  id: string;
  userId: string | null;
  phone: string | null;
  name: string | null;
  daysPrev30: number;
  /** Holds an open membership at the shop. */
  member: boolean;
  payLater: CustomerRisk["payLater"];
};

export type MembershipPlan = { id: string; name: string; deposit: number; bonus: number; durationDays: number; isActive: boolean };

export type MembershipEntry = {
  id: string;
  type: "JOIN" | "SPEND" | "RETURN" | "REFUND" | "EXPIRE";
  depositDelta: number;
  bonusDelta: number;
  depositAfter: number;
  bonusAfter: number;
  mode: string | null;
  reference: string | null;
  note: string | null;
  createdAt: string;
};

/** A customer's membership at the shop (ADR 0006): the deposit is theirs, the bonus is the shop's. */
export type Membership = {
  id: string;
  phone: string;
  name: string | null;
  status: "ACTIVE" | "EXPIRED" | "CLOSED";
  startsAt: string;
  endsAt: string;
  depositBalance: number;
  bonusBalance: number;
  plan: { name: string } & Partial<MembershipPlan>;
  vendor?: { id: string; shopName: string };
  entries?: MembershipEntry[];
};

/** A membership a customer paid for from the app, waiting for the shop to see the money. */
export type MembershipPurchase = {
  id: string;
  status: "PENDING" | "CLAIMED" | "CONFIRMED" | "REJECTED" | "CANCELLED";
  deposit: number;
  bonus: number;
  reference: string | null;
  claimedAt: string | null;
  createdAt: string;
  phone: string;
  customerName: string;
  plan: { id: string; name: string; durationDays: number };
};

export type MembershipsMeta = { held: { members: number; deposits: number; bonuses: number } };

/** Pay-later risk (backend customer-risk.service riskSummary). */
export type CustomerRisk = {
  level: "NONE" | "WATCH" | "COD_OFF" | "DEFAULTER";
  strikes: number;
  refusals: number;
  windowDays: number;
  payLater: { reason: "DEFAULTER" | "SHOP" | "CANCELS"; until: string | null } | null;
  shopBlock: { reason: string; createdAt: string } | null;
  isDefaulter: boolean;
  defaulterReason: string | null;
};

export type CustomerReport = {
  id: string;
  reason: string;
  status: "OPEN" | "RESOLVED";
  resolution: string | null;
  orderId: string | null;
  createdAt: string;
  resolvedAt: string | null;
  user: { id: string; name: string; phone: string | null; isDefaulter: boolean; codBlockedUntil: string | null };
  vendor: { id: string; shopName: string };
};

// ───────── people ─────────

export const VEHICLE_TYPES = ["BIKE", "SCOOTER", "BICYCLE", "CAR", "VAN", "OTHER"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export type Rider = {
  id: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  vehicleType: VehicleType;
  vehicleNumber: string | null;
  idProofType: string | null;
  idProofNumber: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
};
export type RiderRow = Rider & { activeOrders: number };
export type RiderDetail = Rider & {
  orders: { id: string; orderNumber: string; status: OrderStatus; payable: number; riderAssignedAt: string | null; deliveredAt: string | null }[];
  stats: { delivered: number; active: number };
};
export type RiderInput = Omit<Rider, "id" | "createdAt">;

export type CustomerRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isBlocked: boolean;
  isDefaulter: boolean;
  codBlockedUntil: string | null;
  coinBalance: number;
  createdAt: string;
  orderCount: number;
  totalSpent: number;
  /** Platform tags; null for someone who never bought. */
  tags: CustomerTags | null;
};
export type CustomerDetail = Omit<CustomerRow, "orderCount" | "totalSpent" | "tags"> & {
  referralCode?: string | null;
  addresses: (ShippingAddress & { id: string; type: string; isDefault: boolean })[];
  orders: { id: string; orderNumber: string; status: OrderStatus; payable: number; createdAt: string }[];
  coinTransactions: { id: string; type: string; amount: number; balanceAfter: number; note: string | null; createdAt: string }[];
  referralReceived?: { referrer: { id: string; name: string; email: string; phone: string | null } } | null;
  referralsGiven?: { id: string; status: string; referrerCoins: number; createdAt: string; referee: { id: string; name: string; email: string; phone: string | null } }[];
  stats: { deliveredOrders: number; totalSpent: number };
  risk: CustomerRisk;
  tags: CustomerTags | null;
};

// ───────── marketing ─────────

export type Coupon = {
  id: string;
  code: string;
  description: string;
  type: "PERCENT" | "FLAT";
  value: number;
  maxDiscount: number | null;
  minOrderValue: number;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  firstOrderOnly: boolean;
  isActive: boolean;
  summary?: string;
};
export type CouponInput = Omit<Coupon, "id" | "usedCount" | "summary">;

export type Banner = {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  linkType: "NONE" | "PRODUCT" | "CATEGORY" | "SEARCH" | "URL";
  linkValue: string | null;
  placement: "HOME_CAROUSEL" | "HOME_STRIP";
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
};
export type BannerInput = Omit<Banner, "id">;

export type Review = {
  id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  isHidden: boolean;
  createdAt: string;
  user: { id: string; name: string; email: string };
  product: { id: string; name: string; slug: string };
};

export type Settings = {
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  adminEmail: string;
  adminWhatsapp: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  coinEarnPer100: number;
  coinMaxRedeemPercent: number;
  returnPolicy: ReturnPolicy;
  returnHours: number;
  codEnabled: boolean;
  upiOnDeliveryEnabled: boolean;
  referralEnabled: boolean;
  referralReferrerCoins: number;
  referralRefereeCoins: number;
  /** GST rates products may use, in basis points. */
  gstRatesBps: number[];
};

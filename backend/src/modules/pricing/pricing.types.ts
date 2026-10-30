export type DeliveryTerms = {
  ratePerKm: number;
  minFee: number;
  /** Items total at or above which delivery is free (null = never). */
  freeAbove: number | null;
  /** Furthest the shop delivers. */
  maxKm: number;
};

/** The fee before any free-delivery threshold, for showing "₹40 delivery" next to a shop. */
export type DeliveryQuote = { distanceKm: number | null; fee: number; freeAbove: number | null; deliverable: boolean };

export type PricingLine = { mrp: number; price: number; quantity: number };

/** A listing's own selling price and MRP. */
export type ListingPriceTerms = { price: number; mrp: number };

/** A batch's overrides: its offer price and the MRP printed on it. */
export type BatchPriceTerms = { salePrice: number | null; mrp: number | null };

/** Units that sell at one price and MRP; one bill line. */
export type PriceTier = { quantity: number; price: number; mrp: number };

export type PricingCoupon = {
  code: string;
  type: "PERCENT" | "FLAT";
  value: number;
  maxDiscount: number | null;
  minOrderValue: number;
};

export type PricingSettings = {
  deliveryFee: number;
  freeDeliveryThreshold: number;
  coinEarnPer100: number;
  coinMaxRedeemPercent: number;
};

export type PricingInput = {
  lines: PricingLine[];
  coupon?: PricingCoupon | null;
  coinBalance: number;
  useCoins: boolean;
  settings: PricingSettings;
  /**
   * The shop's distance-based fee (see delivery.ts). When given it replaces the store-wide
   * flat fee; `freeAbove` is the shop's own free-delivery threshold.
   */
  delivery?: { fee: number; freeAbove: number | null } | null;
};

export type PriceSummary = {
  itemCount: number;
  itemsMrp: number;
  itemsTotal: number;
  mrpDiscount: number;
  couponCode: string | null;
  couponDiscount: number;
  couponError: string | null;
  coinsAvailable: number;
  coinsRedeemable: number;
  coinsUsed: number;
  coinsDiscount: number;
  deliveryFee: number;
  amountForFreeDelivery: number;
  payable: number;
  totalSavings: number;
  coinsToEarn: number;
};

export type Period = "WEEKLY" | "MONTHLY";

export type FeeMode = "PER_DELIVERY" | "PER_PERIOD";

export type PaymentPlan = "UPFRONT" | "TWO_INSTALMENTS" | "END_OF_PERIOD";

export type Schedule = { startDate: string; endDate: string; dates: string[]; skipped: string[] };

export type SubscriptionTerms = { quantity: number; pricePerDelivery: number; deliveryFee: number; deliveryFeeMode: FeeMode };

export type SubscriptionQuote = {
  deliveries: number;
  perDelivery: { goods: number; deliveryFee: number };
  goodsTotal: number;
  deliveryTotal: number;
  total: number;
};

export type Instalment = { sequence: number; dueDate: string; amount: number };

export type LedgerInput = {
  /** Value of drops already delivered (goods + per-drop fees). */
  delivered: number;
  /** One-off period delivery fee, charged from the first drop on. */
  periodFee: number;
  /** Everything still scheduled, for the expected total. */
  scheduled: number;
  paid: number;
  instalments: Instalment[];
  plan: PaymentPlan;
  today: string;
};

export type InstalmentStatus = Instalment & { status: "PAID" | "PARTLY_PAID" | "DUE" | "OVERDUE" | "UPCOMING" };

export type Ledger = {
  charged: number;
  paid: number;
  /** Charged minus paid; negative means the customer is in credit (paid ahead). */
  balance: number;
  expectedTotal: number;
  /** What the customer should pay now under their plan. */
  dueNow: number;
  instalments: InstalmentStatus[];
};

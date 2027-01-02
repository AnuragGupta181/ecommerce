import type { Tone } from "@/components/ui/badge";

/** Return rules and returns of online orders (ADR 0016, backend modules/returns). */
export type ReturnPolicy = "NONE" | "REPLACE" | "REFUND";
export type ReturnRule = { policy: ReturnPolicy; hours: number };
export type ReturnReason = "CHANGED_MIND" | "DAMAGED" | "EXPIRED" | "WRONG_ITEM";
export type ReturnStatus = "OPEN" | "REPLACED" | "REFUNDED" | "REJECTED" | "LAPSED" | "CANCELLED";
export type ReturnRefundMode = "CASH" | "ONLINE";
export type ReturnWish = "REPLACEMENT" | "REFUND";
export type ReturnLine = { orderItemId: string; quantity: number };

export type ReturnRow = {
  id: string;
  code: string;
  status: ReturnStatus;
  reason: ReturnReason;
  wish: ReturnWish;
  createdAt: string;
  expiresAt: string;
  closedAt: string | null;
  refundAmount: number;
  refundMode: ReturnRefundMode | null;
  vendor: { id: string; shopName: string } | null;
  order: { id: string; orderNumber: string; user: { name: string; phone: string | null } };
  itemCount: number;
};

export type RefundQuote = { refundAmount: number; membershipBack: number; coinsBack: number; deliveryFee: number; goodsAmount: number };

export type ReturnDetail = RefundQuote & {
  id: string;
  code: string;
  status: ReturnStatus;
  reason: ReturnReason;
  wish: ReturnWish;
  note: string | null;
  photoUrl: string | null;
  atCounter: boolean;
  createdAt: string;
  expiresAt: string;
  closedAt: string | null;
  closedByRole: string | null;
  rejectReason: string | null;
  refundMode: ReturnRefundMode | null;
  refundReference: string | null;
  vendor: { id: string; shopName: string } | null;
  order: { id: string; orderNumber: string; deliveredAt: string | null; paymentMethod: string; payable: number; customer: { id: string; name: string; phone: string | null } };
  items: { id: string; orderItemId: string; quantity: number; productName: string; variantLabel: string; imageUrl: string | null; price: number; returnPolicy: ReturnPolicy | null; expiryDates: (string | null)[] }[];
  /** Open returns only. */
  refund: RefundQuote | null;
  canReplace: boolean;
};

export type ReturnLookup = {
  returnId: string | null;
  orders: {
    id: string;
    orderNumber: string;
    deliveredAt: string | null;
    payable: number;
    openReturnId: string | null;
    user: { name: string; phone: string | null };
    items: { id: string; productName: string; variantLabel: string; imageUrl: string | null; price: number; quantity: number; returns: ReturnRule & { until: string | null; quantityLeft: number; canReturn: boolean } }[];
  }[];
};

export type ShopReturnRule = {
  categoryId: string;
  name: string;
  parentId: string | null;
  admin: ReturnRule;
  own: { policy: ReturnPolicy; hours: number | null; updatedAt: string } | null;
  effective: ReturnRule;
};

export type AcceptReturnInput = { outcome: "REPLACE" | "REFUND"; refundMode?: ReturnRefundMode; reference?: string; items: ReturnLine[]; ownerPin?: string };
export type CounterReturnRequest = { orderId: string; items: ReturnLine[]; reason: ReturnReason; wish: ReturnWish; note?: string };

export const RETURN_POLICIES: ReturnPolicy[] = ["NONE", "REPLACE", "REFUND"];
export const RETURN_POLICY_LABEL: Record<ReturnPolicy, string> = { NONE: "Only damaged, expired or wrong items", REPLACE: "Exchange only", REFUND: "Exchange or money back" };
export const RETURN_REASON_LABEL: Record<ReturnReason, string> = { CHANGED_MIND: "Changed mind, size or fit", DAMAGED: "Damaged or faulty", EXPIRED: "Expired", WRONG_ITEM: "Wrong item delivered" };
export const RETURN_REASONS = Object.keys(RETURN_REASON_LABEL) as ReturnReason[];
export const RETURN_WISH_LABEL: Record<ReturnWish, string> = { REPLACEMENT: "A new item", REFUND: "Money back" };
export const REFUND_MODE_LABEL: Record<ReturnRefundMode, string> = { CASH: "Cash", ONLINE: "Online (UPI)" };

export const returnStatusView: Record<ReturnStatus, { tone: Tone; label: string }> = {
  OPEN: { tone: "warning", label: "Waiting for the customer" },
  REPLACED: { tone: "success", label: "New item given" },
  REFUNDED: { tone: "success", label: "Money given back" },
  REJECTED: { tone: "danger", label: "Refused" },
  LAPSED: { tone: "neutral", label: "Customer did not come" },
  CANCELLED: { tone: "neutral", label: "Cancelled by the customer" },
};

/** 24 → "24 hours", 48 → "2 days". */
export function hoursLabel(hours: number): string {
  if (hours >= 48 && hours % 24 === 0) return `${hours / 24} days`;
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

export const ruleLabel = (rule: ReturnRule) => `${RETURN_POLICY_LABEL[rule.policy]}, within ${hoursLabel(rule.hours)}`;

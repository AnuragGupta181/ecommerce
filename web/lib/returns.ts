import { formatDateTime, formatINR } from "./format";

/** Return rules and returns (ADR 0016). Pure, and the same file as mobile/src/lib/returns.ts. */
export type ReturnPolicy = "NONE" | "REPLACE" | "REFUND";
export type ReturnRule = { policy: ReturnPolicy; hours: number };
export type ReturnReason = "CHANGED_MIND" | "DAMAGED" | "EXPIRED" | "WRONG_ITEM";
export type ReturnWish = "REPLACEMENT" | "REFUND";

/** An order line's rule, and what can still be asked for. */
export type ItemReturns = ReturnRule & { until: string | null; quantityLeft: number; canReturn: boolean };

export type OrderReturn = {
  id: string;
  /** Shown at the counter; only while the return is open. */
  code: string | null;
  status: "OPEN" | "REPLACED" | "REFUNDED" | "REJECTED" | "LAPSED" | "CANCELLED";
  reason: ReturnReason;
  wish: ReturnWish;
  createdAt: string;
  expiresAt: string;
  closedAt: string | null;
  rejectReason: string | null;
  refundMode: "CASH" | "ONLINE" | null;
  refundReference: string | null;
  refundAmount: number;
  membershipBack: number;
  coinsBack: number;
  items: { orderItemId: string; quantity: number }[];
};

export type ReturnRequest = { items: { orderItemId: string; quantity: number }[]; reason: ReturnReason; wish: ReturnWish; note?: string; photoUrl?: string };

export const RETURN_REASONS: { value: ReturnReason; label: string }[] = [
  { value: "DAMAGED", label: "Damaged or faulty" },
  { value: "WRONG_ITEM", label: "Wrong item" },
  { value: "EXPIRED", label: "Expired" },
  { value: "CHANGED_MIND", label: "Changed my mind, size or fit" },
];

export const WISH_LABEL: Record<ReturnWish, string> = { REPLACEMENT: "A new item", REFUND: "My money back" };

/** 24 → "24 hours", 48 → "2 days". */
export function hoursLabel(hours: number): string {
  if (hours >= 48 && hours % 24 === 0) return `${hours / 24} days`;
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

/** The rule in one line, for the product page and checkout. */
export function ruleText(rule: ReturnRule): string {
  const time = `within ${hoursLabel(rule.hours)}`;
  if (rule.policy === "NONE") return `No returns, except damaged, expired or wrong items ${time}`;
  return rule.policy === "REPLACE" ? `Exchange ${time}` : `Exchange or money back ${time}`;
}

/** Faulty goods always go back; a change of mind only as far as every chosen item allows. */
export function wishesFor(policies: readonly ReturnPolicy[], reason: ReturnReason): ReturnWish[] {
  if (reason !== "CHANGED_MIND") return ["REPLACEMENT", "REFUND"];
  if (policies.includes("NONE")) return [];
  return policies.includes("REPLACE") ? ["REPLACEMENT"] : ["REPLACEMENT", "REFUND"];
}

/** The shop sees a photo before the customer travels; an expired packet usually needs none. */
export const needsPhoto = (reason: ReturnReason | undefined) => reason === "DAMAGED" || reason === "WRONG_ITEM";

/** How a return stands or ended, in the customer's words. */
export function returnOutcome(row: OrderReturn, shopName: string): { title: string; body: string; tone: "good" | "bad" | "moving" } {
  switch (row.status) {
    case "OPEN":
      return { title: "Bring it to the shop", body: `Come by ${formatDateTime(row.expiresAt)}. ${shopName} checks the item, then gives you a new one or your money back. If you do not come by then, the return closes by itself.`, tone: "moving" };
    case "REPLACED":
      return { title: "New item given", body: `${shopName} gave you a new item.`, tone: "good" };
    case "REFUNDED": {
      const parts = [
        row.refundAmount > 0 ? `${formatINR(row.refundAmount)} ${row.refundMode === "ONLINE" ? `by UPI${row.refundReference ? ` (ref ${row.refundReference})` : ""}` : "in cash"}` : null,
        row.membershipBack > 0 ? `${formatINR(row.membershipBack)} to your membership` : null,
        row.coinsBack > 0 ? `${row.coinsBack} coins` : null,
      ].filter(Boolean);
      return { title: "Money given back", body: parts.length > 0 ? `You got ${parts.join(", ")}.` : "The shop accepted your return.", tone: "good" };
    }
    case "REJECTED":
      return { title: "Return refused", body: `${shopName} checked the item and refused the return.${row.rejectReason ? ` Reason: ${row.rejectReason}` : ""}`, tone: "bad" };
    case "LAPSED":
      return { title: "Return closed", body: "The item was not brought to the shop in time.", tone: "bad" };
    case "CANCELLED":
      return { title: "Return cancelled", body: "You cancelled this return.", tone: "bad" };
  }
}

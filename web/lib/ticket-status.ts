import type { TicketCategory, TicketDetail, TicketStatus, TicketSummary } from "./types";

/**
 * Same labels as the app (mobile src/lib/ticket-status.ts). The app maps each status to a colour;
 * the web maps it to a tone so the badge classes stay in the component and meet contrast on cream.
 */
export type TicketTone = "waiting" | "moving" | "good" | "done";

export const TICKET_STATUS: Record<TicketStatus, { label: string; tone: TicketTone }> = {
  OPEN: { label: "Open", tone: "waiting" },
  IN_PROGRESS: { label: "In progress", tone: "moving" },
  RESOLVED: { label: "Resolved", tone: "good" },
  CLOSED: { label: "Closed", tone: "done" },
};

/** Shop problems go to the shop that can fix them; app, payment and account problems go to GroLo (mobile tickets/new.tsx). */
export const TICKET_CATEGORIES: { value: TicketCategory; label: string; description: string }[] = [
  { value: "ORDER_ISSUE", label: "An order", description: "Missing, damaged or wrong items. The shop will help." },
  { value: "SUBSCRIPTION_ISSUE", label: "A subscription", description: "Late or missed deliveries. The shop will help." },
  { value: "PAYMENT", label: "Payment or refund", description: "GroLo support" },
  { value: "VENDOR_COMPLAINT", label: "Complaint about a shop", description: "GroLo support" },
  { value: "APP_BUG", label: "The website isn't working", description: "GroLo support" },
  { value: "ACCOUNT", label: "My account", description: "GroLo support" },
  { value: "OTHER", label: "Something else", description: "GroLo support" },
];

export const TICKET_AUTHOR: Record<TicketDetail["messages"][number]["authorRole"], string> = {
  CUSTOMER: "You",
  VENDOR: "Shop",
  ADMIN: "GroLo support",
  SYSTEM: "Update",
};

/** The backend's own limits (tickets.schema.ts), so the Send button only lights up for a ticket it will accept. */
export const SUBJECT_MIN = 4;
export const MESSAGE_MIN = 5;

export function canSubmitTicket(subject: string, message: string): boolean {
  return subject.trim().length >= SUBJECT_MIN && message.trim().length >= MESSAGE_MIN;
}

export function isTicketCategory(value: string | null | undefined): value is TicketCategory {
  return TICKET_CATEGORIES.some((option) => option.value === value);
}

export type TicketDraftParams = { category: TicketCategory; orderId?: string; subscriptionId?: string };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Where "Report a problem" was pressed decides the starting point: from an order it is about that
 * order, from a subscription about that subscription. Unknown values from the URL are dropped.
 */
export function ticketDraftFromParams(params: URLSearchParams): TicketDraftParams {
  const orderId = params.get("orderId") ?? undefined;
  const subscriptionId = params.get("subscriptionId") ?? undefined;
  const validOrder = orderId && ID.test(orderId) ? orderId : undefined;
  const validSubscription = subscriptionId && ID.test(subscriptionId) ? subscriptionId : undefined;
  const raw = params.get("category");
  const category: TicketCategory = isTicketCategory(raw) ? raw : validOrder ? "ORDER_ISSUE" : validSubscription ? "SUBSCRIPTION_ISSUE" : "OTHER";
  return { category, orderId: validOrder, subscriptionId: validSubscription };
}

/** Who answers: the shop for minor tickets about it, otherwise GroLo (mobile tickets/index.tsx). */
export function ticketHandler(ticket: Pick<TicketSummary, "level" | "vendor">): string {
  return ticket.level === "MINOR" && ticket.vendor ? ticket.vendor.shopName : "GroLo support";
}

/** The detail screen's line, which prefers the server's own `handledBy` when it sends one. */
export function ticketHandledBy(ticket: Pick<TicketDetail, "handledBy" | "level" | "vendor">): string {
  if (ticket.handledBy === "SHOP" && ticket.vendor) return `handled by ${ticket.vendor.shopName}`;
  if (ticket.handledBy === "PLATFORM") return "handled by GroLo support";
  return `handled by ${ticketHandler(ticket)}`;
}

import type { Tone } from "@/components/ui/badge";
import type { BatchStatus, DeliveryStatus, TicketStatus, VendorStatus } from "./marketplace-types";
import type { CustomerActivity, SearchTagStatus } from "./types";

/** Badge colours for marketplace statuses, shared by server pages and client components. */
export const deliveryTone: Record<DeliveryStatus, Tone> = { SCHEDULED: "info", DELIVERED: "success", MISSED: "danger", SKIPPED: "neutral", CANCELLED: "neutral" };

export const ticketTone: Record<TicketStatus, Tone> = { OPEN: "warning", IN_PROGRESS: "info", RESOLVED: "success", CLOSED: "neutral" };

export const vendorStatusTone: Record<VendorStatus, Tone> = { PENDING: "warning", APPROVED: "success", SUSPENDED: "danger", REJECTED: "neutral" };

export const batchStatus: Record<BatchStatus, { tone: Tone; label: string }> = {
  ACTIVE: { tone: "success", label: "On sale" },
  ON_HOLD: { tone: "info", label: "On hold" },
  EXPIRED: { tone: "danger", label: "Expired" },
  RECALLED: { tone: "danger", label: "Recalled" },
};


/** Customer activity tags (ADR 0006): what each one means, for badges and filters. */
export const customerActivity: Record<CustomerActivity, { tone: Tone; label: string; hint: string }> = {
  NEW: { tone: "info", label: "New", hint: "First purchase in the last 30 days" },
  DAILY: { tone: "success", label: "Daily", hint: "Bought on 20 or more of the last 30 days" },
  ACTIVE: { tone: "success", label: "Active", hint: "Bought on 4 or more of the last 30 days" },
  OCCASIONAL: { tone: "neutral", label: "Occasional", hint: "Bought on 1 to 3 of the last 30 days" },
  SLIPPING: { tone: "warning", label: "Slipping", hint: "Was a regular, now comes half as often or not for 15 days" },
  LOST: { tone: "danger", label: "Lost", hint: "No purchase in 60 days" },
};

/** Search tag state of a product (ADR 0007). */
export const searchTagStatus: Record<SearchTagStatus, { tone: Tone; label: string }> = {
  PENDING: { tone: "warning", label: "Tags pending" },
  READY: { tone: "success", label: "Tags ready" },
  FAILED: { tone: "danger", label: "Tags failed" },
};

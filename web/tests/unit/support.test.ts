import { describe, expect, it } from "vitest";
import { formatIntent, parseIntent, withIntent } from "@/lib/intent";
import { canSubmitTicket, isTicketCategory, TICKET_CATEGORIES, TICKET_STATUS, ticketDraftFromParams, ticketHandledBy, ticketHandler } from "@/lib/ticket-status";

describe("ticket status", () => {
  it("labels every status the way the app does", () => {
    expect(Object.fromEntries(Object.entries(TICKET_STATUS).map(([status, { label }]) => [status, label]))).toEqual({
      OPEN: "Open",
      IN_PROGRESS: "In progress",
      RESOLVED: "Resolved",
      CLOSED: "Closed",
    });
  });

  it("offers every category the backend accepts, once", () => {
    const values = TICKET_CATEGORIES.map((option) => option.value);
    expect(new Set(values).size).toBe(values.length);
    expect([...values].sort()).toEqual(["ACCOUNT", "APP_BUG", "ORDER_ISSUE", "OTHER", "PAYMENT", "SUBSCRIPTION_ISSUE", "VENDOR_COMPLAINT"]);
    expect(isTicketCategory("ORDER_ISSUE")).toBe(true);
    expect(isTicketCategory("REFUND")).toBe(false);
    expect(isTicketCategory(null)).toBe(false);
  });

  it("only enables Send once the backend's minimum lengths are met", () => {
    expect(canSubmitTicket("Leak", "Burst")).toBe(true);
    expect(canSubmitTicket("   Lea  ", "Burst")).toBe(false);
    expect(canSubmitTicket("Leaking", "Bad ")).toBe(false);
  });
});

describe("ticket draft from the URL", () => {
  it("starts about the order it was raised from", () => {
    expect(ticketDraftFromParams(new URLSearchParams("orderId=ord_1"))).toEqual({ category: "ORDER_ISSUE", orderId: "ord_1", subscriptionId: undefined });
    expect(ticketDraftFromParams(new URLSearchParams("orderId=ord_1&category=ORDER_ISSUE")).category).toBe("ORDER_ISSUE");
    expect(ticketDraftFromParams(new URLSearchParams("subscriptionId=sub-2")).category).toBe("SUBSCRIPTION_ISSUE");
  });

  it("honours a known category and falls back to Something else", () => {
    expect(ticketDraftFromParams(new URLSearchParams("category=VENDOR_COMPLAINT")).category).toBe("VENDOR_COMPLAINT");
    expect(ticketDraftFromParams(new URLSearchParams("category=nope")).category).toBe("OTHER");
    expect(ticketDraftFromParams(new URLSearchParams()).category).toBe("OTHER");
  });

  it("drops ids that are not plain ids", () => {
    const draft = ticketDraftFromParams(new URLSearchParams({ orderId: "../admin", subscriptionId: "a b" }));
    expect(draft).toEqual({ category: "OTHER", orderId: undefined, subscriptionId: undefined });
  });
});

describe("who handles a ticket", () => {
  const shop = { id: "v1", shopName: "Sharma Dairy" };
  it("is the shop for minor tickets about it, otherwise GroLo", () => {
    expect(ticketHandler({ level: "MINOR", vendor: shop })).toBe("Sharma Dairy");
    expect(ticketHandler({ level: "MAJOR", vendor: shop })).toBe("GroLo support");
    expect(ticketHandler({ level: "MINOR", vendor: null })).toBe("GroLo support");
  });

  it("prefers the server's handledBy on the detail screen", () => {
    expect(ticketHandledBy({ handledBy: "SHOP", level: "MAJOR", vendor: shop })).toBe("handled by Sharma Dairy");
    expect(ticketHandledBy({ handledBy: "PLATFORM", level: "MINOR", vendor: shop })).toBe("handled by GroLo support");
    expect(ticketHandledBy({ level: "MINOR", vendor: shop })).toBe("handled by Sharma Dairy");
  });
});

describe("message shop intent", () => {
  it("round-trips through login and rejects anything odd", () => {
    const intent = { kind: "chat" as const, vendorId: "vendor_9" };
    expect(parseIntent(formatIntent(intent))).toEqual(intent);
    expect(withIntent("/shop/sharma-dairy", intent)).toBe("/shop/sharma-dairy?intent=chat%3Avendor_9");
    for (const bad of ["chat", "chat:", "chat:a:b", "chat:../x"]) expect(parseIntent(bad)).toBeNull();
  });
});

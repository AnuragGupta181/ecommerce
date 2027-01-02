import { hoursLabel, needsPhoto, returnOutcome, ruleText, wishesFor, type OrderReturn } from "@/lib/returns";

const row: OrderReturn = {
  id: "r1", code: "482913", status: "OPEN", reason: "DAMAGED", wish: "REFUND", createdAt: "2027-01-02T10:00:00Z", expiresAt: "2027-01-04T10:00:00Z", closedAt: null,
  rejectReason: null, refundMode: null, refundReference: null, refundAmount: 0, membershipBack: 0, coinsBack: 0, items: [{ orderItemId: "i1", quantity: 1 }],
};

describe("returns", () => {
  it("says the rule in plain words", () => {
    expect(hoursLabel(24)).toBe("24 hours");
    expect(hoursLabel(48)).toBe("2 days");
    expect(ruleText({ policy: "NONE", hours: 24 })).toBe("No returns, except damaged, expired or wrong items within 24 hours");
    expect(ruleText({ policy: "REPLACE", hours: 48 })).toBe("Exchange within 2 days");
    expect(ruleText({ policy: "REFUND", hours: 48 })).toBe("Exchange or money back within 2 days");
  });

  it("offers only what the rules of every chosen item allow", () => {
    expect(wishesFor(["NONE"], "CHANGED_MIND")).toEqual([]);
    expect(wishesFor(["REFUND", "REPLACE"], "CHANGED_MIND")).toEqual(["REPLACEMENT"]);
    expect(wishesFor(["REFUND", "NONE"], "CHANGED_MIND")).toEqual([]);
    expect(wishesFor(["REFUND"], "CHANGED_MIND")).toEqual(["REPLACEMENT", "REFUND"]);
    expect(wishesFor(["NONE"], "DAMAGED")).toEqual(["REPLACEMENT", "REFUND"]);
  });

  it("needs a photo of damaged and wrong items only", () => {
    expect([needsPhoto("DAMAGED"), needsPhoto("WRONG_ITEM"), needsPhoto("EXPIRED"), needsPhoto("CHANGED_MIND"), needsPhoto(undefined)]).toEqual([true, true, false, false, false]);
  });

  it("tells how a return ended and how the money came back", () => {
    expect(returnOutcome(row, "Sharma Dairy").title).toBe("Bring it to the shop");
    expect(returnOutcome({ ...row, status: "REFUNDED", refundAmount: 12_000, refundMode: "ONLINE", refundReference: "UPI9", coinsBack: 5 }, "Sharma Dairy").body).toBe("You got ₹120 by UPI (ref UPI9), 5 coins.");
    expect(returnOutcome({ ...row, status: "REFUNDED", refundAmount: 12_000, refundMode: "CASH", membershipBack: 3_000 }, "Sharma Dairy").body).toBe("You got ₹120 in cash, ₹30 to your membership.");
    expect(returnOutcome({ ...row, status: "REJECTED", rejectReason: "The seal is open" }, "Sharma Dairy").body).toContain("Reason: The seal is open");
  });
});

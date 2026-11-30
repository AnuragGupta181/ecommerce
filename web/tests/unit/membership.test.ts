import { claimReference, durationLabel, entryAmount, membershipOffer, openPurchases, purchaseStatus } from "@/lib/membership";


describe("durationLabel", () => {
  it("speaks in years, months or days", () => {
    expect(durationLabel(365)).toBe("1 year");
    expect(durationLabel(730)).toBe("2 years");
    expect(durationLabel(180)).toBe("6 months");
    expect(durationLabel(45)).toBe("45 days");
    expect(durationLabel(30)).toBe("30 days");
  });
});

describe("membershipOffer", () => {
  it("shows what is paid and what can be spent", () => {
    const offer = membershipOffer({ id: "p1", name: "Silver", deposit: 100_000, bonus: 10_000, durationDays: 365 });
    expect(offer.headline).toContain("1,000");
    expect(offer.headline).toContain("1,100");
    expect(offer.bonusLine).toContain("100");
    expect(offer.bonusLine).toContain("1 year");
  });

  it("has no bonus line for a plan without a bonus", () => {
    const offer = membershipOffer({ id: "p2", name: "Plain", deposit: 50_000, bonus: 0, durationDays: 365 });
    expect(offer.bonusLine).toBeNull();
    expect(offer.headline).toContain("spend");
  });
});

describe("purchaseStatus", () => {
  const base = { deposit: 100_000, rejectReason: null, vendor: { shopName: "Anil kirana" } };

  it("walks the customer through paying and waiting", () => {
    const pending = purchaseStatus({ ...base, status: "PENDING" });
    expect(pending.title).toContain("Anil kirana");
    expect(pending.open).toBe(true);
    expect(purchaseStatus({ ...base, status: "CLAIMED" }).body).toContain("sees the money");
  });

  it("closes on confirmed, rejected and cancelled, with the shop's reason when it rejects", () => {
    expect(purchaseStatus({ ...base, status: "CONFIRMED" }).open).toBe(false);
    expect(purchaseStatus({ ...base, status: "REJECTED", rejectReason: "Money not received" }).body).toContain("Money not received");
    expect(purchaseStatus({ ...base, status: "CANCELLED" }).open).toBe(false);
  });
});

describe("entryAmount", () => {
  it("adds deposit and bonus into one signed amount", () => {
    const join = entryAmount({ depositDelta: 100_000, bonusDelta: 10_000 });
    expect(join.credit).toBe(true);
    expect(join.text).toMatch(/^\+/);
    expect(join.text).toContain("1,100");
    const spend = entryAmount({ depositDelta: -9_000, bonusDelta: -1_000 });
    expect(spend.credit).toBe(false);
    expect(spend.text).toMatch(/^−/);
    expect(spend.text).toContain("100");
  });
});

describe("openPurchases", () => {
  it("keeps only purchases still waiting on the shopper or the shop", () => {
    const list = [{ status: "PENDING" }, { status: "CLAIMED" }, { status: "CONFIRMED" }, { status: "REJECTED" }, { status: "CANCELLED" }] as const;
    expect(openPurchases(list).map((purchase) => purchase.status)).toEqual(["PENDING", "CLAIMED"]);
    expect(openPurchases(undefined)).toEqual([]);
  });
});

describe("claimReference", () => {
  it("trims the reference and leaves it out when blank", () => {
    expect(claimReference("  4321 5678 ")).toBe("4321 5678");
    expect(claimReference("   ")).toBeUndefined();
  });
});

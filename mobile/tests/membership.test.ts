import { durationLabel, membershipOffer, purchaseStatus } from "@/lib/membership";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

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

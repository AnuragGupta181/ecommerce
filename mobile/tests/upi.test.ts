import { amountDue, upiLink } from "@/lib/upi";

describe("amountDue", () => {
  it("asks only for what the membership did not cover", () => {
    expect(amountDue({ payable: 50_000, membershipUsed: 20_000 })).toBe(30_000);
    expect(amountDue({ payable: 50_000, membershipUsed: 0 })).toBe(50_000);
    expect(amountDue({ payable: 50_000 })).toBe(50_000);
    expect(amountDue({ payable: 50_000, membershipUsed: 50_000 })).toBe(0);
  });
});

describe("upiLink", () => {
  it("sends the amount in rupees", () => {
    expect(upiLink({ upiId: "shop@upi", payee: "Shop", amount: amountDue({ payable: 50_000, membershipUsed: 20_000 }), note: "HT-1" })).toContain("am=300.00");
  });
});

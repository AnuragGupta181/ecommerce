import { amountDue, billRows, chosenReason, parseOrderFilter, statusTone, whatsappLink } from "@/lib/orders";

describe("order helpers", () => {
  it("colours statuses like the app", () => {
    expect(statusTone("DELIVERED")).toBe("good");
    expect(statusTone("RETURNED")).toBe("good");
    expect(statusTone("CANCELLED")).toBe("bad");
    expect(statusTone("OUT_FOR_DELIVERY")).toBe("moving");
  });

  it("only accepts known list filters from the URL", () => {
    expect(parseOrderFilter("active")).toBe("active");
    expect(parseOrderFilter("everything")).toBeUndefined();
    expect(parseOrderFilter(null)).toBeUndefined();
  });

  it("needs a real reason before cancelling or returning", () => {
    expect(chosenReason("Ordered by mistake", "")).toBe("Ordered by mistake");
    expect(chosenReason("Other", "  no ")).toBeNull();
    expect(chosenReason("Other", "Changed my mind")).toBe("Changed my mind");
    expect(chosenReason(undefined, "")).toBeNull();
  });

  it("lists the bill from the order's stored figures", () => {
    const rows = billRows({ itemsMrp: 30_000, itemsTotal: 25_000, couponCode: "GROLO50", couponDiscount: 5_000, coinsUsed: 20, fulfilment: "DELIVERY", deliveryFee: 0 });
    expect(rows.map((row) => [row.label, row.value])).toEqual([
      ["Items total (MRP)", "₹300"],
      ["Discount", "− ₹50"],
      ["Coupon GROLO50", "− ₹50"],
      ["GroLo coins", "− 20 coins"],
      ["Delivery", "FREE"],
    ]);
    expect(billRows({ itemsMrp: 100, itemsTotal: 100, couponCode: null, couponDiscount: 0, coinsUsed: 0, fulfilment: "PICKUP", deliveryFee: 0 }).at(-1)?.label).toBe("Pickup");
  });

  it("builds WhatsApp links from any phone format", () => {
    expect(whatsappLink("+91 98765-43210")).toBe("https://wa.me/919876543210");
    expect(whatsappLink(null)).toBeNull();
  });
});

describe("amountDue", () => {
  it("asks only for what a shop membership did not cover", () => {
    expect(amountDue({ payable: 50_000, membershipUsed: 20_000 })).toBe(30_000);
    expect(amountDue({ payable: 50_000, membershipUsed: 0 })).toBe(50_000);
    expect(amountDue({ payable: 50_000 })).toBe(50_000);
    expect(amountDue({ payable: 50_000, membershipUsed: 50_000 })).toBe(0);
  });
});

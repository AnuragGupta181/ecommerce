import { orderSuccessHref, parseOrderSuccess, paymentNextStep } from "@/lib/checkout";

describe("order success", () => {
  const order = { id: "ord_1", orderNumber: "GL-1042", payable: 23_450, coinsToEarn: 23 };

  it("round-trips through the success URL", () => {
    const href = orderSuccessHref(order, "UPI_ON_DELIVERY");
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(parseOrderSuccess(params)).toEqual({ id: "ord_1", orderNumber: "GL-1042", payable: 23_450, coins: 23, method: "UPI_ON_DELIVERY" });
  });

  it("refuses tampered or missing values instead of showing them", () => {
    expect(parseOrderSuccess({ id: "../x", orderNumber: "A", payable: "1" })).toBeNull();
    expect(parseOrderSuccess({ id: "ord_1", payable: "1" })).toBeNull();
    expect(parseOrderSuccess({ id: "ord_1", orderNumber: "A", payable: "-5" })).toBeNull();
    expect(parseOrderSuccess({ id: "ord_1", orderNumber: "A", payable: "100", method: "BITCOIN" })?.method).toBe("COD");
  });

  it("says what happens to the money for each payment method", () => {
    expect(paymentNextStep({ payable: 10_000, method: "COD" })).toBe("₹100 to pay on delivery.");
    expect(paymentNextStep({ payable: 10_000, method: "PAY_AT_SHOP" })).toBe("₹100 to pay at the shop when you collect.");
    expect(paymentNextStep({ payable: 10_000, method: "UPI_TO_SHOP" })).toMatch(/^Pay ₹100 to the shop by UPI/);
  });
});

describe("basket → checkout link", () => {
  it("carries the coupon and coins choice", async () => {
    const { checkoutHref } = await import("@/components/cart/basket");
    expect(checkoutHref("SAVE10", true)).toBe("/checkout?coupon=SAVE10&useCoins=1");
    expect(checkoutHref(undefined, false)).toBe("/checkout");
  });
});

describe("variant labels", () => {
  it("hides the meaningless 'Default' label", async () => {
    const { variantLabel } = await import("@/lib/variant");
    expect(variantLabel("Default")).toBeNull();
    expect(variantLabel(" default ")).toBeNull();
    expect(variantLabel("1 L")).toBe("1 L");
    expect(variantLabel(null)).toBeNull();
  });
});

describe("shop can't take the order", () => {
  const shop = { branchId: "b", branchName: "Hebbal", vendorId: "v", vendorSlug: "s", vendorName: "Sharma Dairy", logoUrl: null, isOpen: true, statusMessage: null, distanceKm: 30, deliveryFee: 0, freeDeliveryAbove: null, deliverable: false };

  it("explains closed and too-far shops", async () => {
    const { shopUnavailableMessage } = await import("@/components/checkout/checkout");
    expect(shopUnavailableMessage(shop, false)).toBe("Sharma Dairy doesn't deliver to this address. Pick it up, or choose a nearer shop.");
    expect(shopUnavailableMessage({ ...shop, isOpen: false, statusMessage: "Back at 4 pm" }, false)).toBe("Sharma Dairy is closed: Back at 4 pm");
    expect(shopUnavailableMessage(null, true)).toBe("This shop can't take this order right now.");
  });
});

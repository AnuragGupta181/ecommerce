import { formatIntent, parseIntent, withIntent, withoutIntent } from "@/lib/intent";

describe("login intents", () => {
  it("round-trips cart and wishlist intents", () => {
    const cart = { kind: "cart" as const, variantId: "var_1", quantity: 2 };
    const fromShop = { ...cart, branchId: "br-9" };
    const wish = { kind: "wishlist" as const, productId: "prod_7" };
    for (const intent of [cart, fromShop, wish]) expect(parseIntent(formatIntent(intent))).toEqual(intent);
  });

  it("ignores anything malformed instead of acting on it", () => {
    for (const bad of ["", "cart", "cart:v", "cart:v:0", "cart:v:-1", "cart:v:1.5", "cart:v:999", "cart:v:1:b:x", "cart:v/../x:1", "wishlist:", "wishlist:a:b", "order:1", null]) {
      expect(parseIntent(bad)).toBeNull();
    }
  });

  it("attaches to and strips from a path, keeping other params", () => {
    const next = withIntent("/product/milk?variant=2", { kind: "cart", variantId: "v1", quantity: 1 });
    expect(next).toBe("/product/milk?variant=2&intent=cart%3Av1%3A1");
    expect(withoutIntent(next)).toBe("/product/milk?variant=2");
    expect(withoutIntent("/")).toBe("/");
  });
});

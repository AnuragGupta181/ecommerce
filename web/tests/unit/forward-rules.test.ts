import { CSRF_HEADER, forwardablePath, isTrustedWrite } from "@/lib/server/forward-rules";

describe("forwardablePath", () => {
  it("forwards shopper endpoints", () => {
    expect(forwardablePath(["cart", "items"])).toBe("/cart/items");
    expect(forwardablePath(["products", "amul-milk", "similar"])).toBe("/products/amul-milk/similar");
    expect(forwardablePath(["auth", "me"])).toBe("/auth/me");
    expect(forwardablePath(["auth", "password", "forgot"])).toBe("/auth/password/forgot");
  });

  it("never forwards admin, vendor, cron or token-minting endpoints", () => {
    expect(forwardablePath(["admin", "orders"])).toBeNull();
    expect(forwardablePath(["vendor", "listings"])).toBeNull();
    expect(forwardablePath(["cron", "daily"])).toBeNull();
    expect(forwardablePath(["rider-schedule", "x"])).toBeNull();
    for (const minting of ["login", "register", "refresh", "logout"]) expect(forwardablePath(["auth", minting])).toBeNull();
  });

  it("rejects traversal and odd characters", () => {
    expect(forwardablePath([])).toBeNull();
    expect(forwardablePath(["cart", ".."])).toBeNull();
    expect(forwardablePath(["cart", "..", "admin"])).toBeNull();
    expect(forwardablePath(["cart", "a b"])).toBeNull();
    expect(forwardablePath(["cart", "a%2F"])).toBeNull();
  });
});

describe("isTrustedWrite (CSRF)", () => {
  const origin = "https://haat-web.vercel.app";
  const headers = (entries: Record<string, string>) => new Headers(entries);

  it("allows reads without ceremony", () => {
    expect(isTrustedWrite("GET", headers({}), origin)).toBe(true);
  });

  it("requires our header on writes", () => {
    expect(isTrustedWrite("POST", headers({}), origin)).toBe(false);
    expect(isTrustedWrite("POST", headers({ [CSRF_HEADER]: "1", "sec-fetch-site": "same-origin", origin }), origin)).toBe(true);
  });

  it("rejects cross-site writes even with the header", () => {
    expect(isTrustedWrite("DELETE", headers({ [CSRF_HEADER]: "1", "sec-fetch-site": "cross-site" }), origin)).toBe(false);
    expect(isTrustedWrite("PATCH", headers({ [CSRF_HEADER]: "1", origin: "https://evil.example" }), origin)).toBe(false);
  });
});

import { isAuthPage, loginUrl, needsLogin, safeNext } from "@/lib/auth/routes";
import { decodeToken, isShopperToken, parseProfile, profileFromUpdate } from "@/lib/auth/session";
import { locationHeaderFromCookie, parseLocation, serializeLocation } from "@/lib/location";

function jwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256" })}.${encode(payload)}.signature`;
}

const now = 1_800_000_000;

describe("shopper tokens", () => {
  it("accepts an unexpired CUSTOMER token only", () => {
    expect(isShopperToken(jwt({ sub: "u1", role: "CUSTOMER", exp: now + 600 }), now)).toBe(true);
    expect(isShopperToken(jwt({ sub: "u1", role: "ADMIN", exp: now + 600 }), now)).toBe(false);
    expect(isShopperToken(jwt({ sub: "u1", role: "VENDOR", exp: now + 600 }), now)).toBe(false);
  });

  it("treats a token about to expire as expired, so it never dies mid-request", () => {
    expect(isShopperToken(jwt({ sub: "u1", role: "CUSTOMER", exp: now + 10 }), now)).toBe(false);
    expect(isShopperToken(jwt({ sub: "u1", role: "CUSTOMER", exp: now - 1 }), now)).toBe(false);
  });

  it("rejects malformed tokens without throwing", () => {
    expect(decodeToken("not-a-jwt")).toBeNull();
    expect(decodeToken("a.b.c")).toBeNull();
    expect(isShopperToken(undefined, now)).toBe(false);
    expect(decodeToken(jwt({ sub: 1, role: "CUSTOMER", exp: now }))).toBeNull();
  });

  it("reads the display profile defensively", () => {
    expect(parseProfile(JSON.stringify({ name: "Asha", email: "a@x.in" }))).toEqual({ name: "Asha", email: "a@x.in" });
    expect(parseProfile("{broken")).toBeNull();
    expect(parseProfile(JSON.stringify({ email: "a@x.in" }))).toBeNull();
  });
});

describe("protected pages", () => {
  it("lets guests browse the store but not their account", () => {
    for (const open of ["/", "/products", "/product/amul-milk", "/shop/sharma-dairy", "/search", "/categories", "/plans/1"]) expect(needsLogin(open)).toBe(false);
    for (const closed of ["/cart", "/checkout", "/orders", "/orders/abc", "/account", "/account/addresses", "/wishlist", "/chat/1", "/tickets/new"]) expect(needsLogin(closed)).toBe(true);
    expect(needsLogin("/cartoons")).toBe(false);
  });

  it("guards membership payments but not the memberships a shop page sells", () => {
    expect(needsLogin("/membership/abc")).toBe(true);
    expect(needsLogin("/account/memberships")).toBe(true);
    expect(needsLogin("/memberships-info")).toBe(false);
  });

  it("knows the auth pages", () => {
    expect(isAuthPage("/login")).toBe(true);
    expect(isAuthPage("/signup")).toBe(true);
    expect(isAuthPage("/account")).toBe(false);
  });
});

describe("safeNext (open-redirect guard)", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNext("/product/milk?variant=2")).toBe("/product/milk?variant=2");
    expect(safeNext("/checkout")).toBe("/checkout");
  });

  it("refuses anything that could leave the site", () => {
    for (const hostile of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "evil", "", null, undefined]) {
      expect(safeNext(hostile)).toBe("/");
    }
  });

  it("never loops back to an auth page", () => {
    expect(safeNext("/login?next=/cart")).toBe("/");
  });

  it("builds the login URL", () => {
    expect(loginUrl("/cart")).toBe("/login?next=%2Fcart");
    expect(loginUrl("/")).toBe("/login");
  });
});

describe("location cookie", () => {
  it("round-trips and formats the X-Location header", () => {
    const raw = serializeLocation({ lat: 13.035, lng: 77.597, label: "Hebbal", source: "manual" });
    expect(parseLocation(raw)).toEqual({ lat: 13.035, lng: 77.597, label: "Hebbal", source: "manual" });
    expect(locationHeaderFromCookie(raw)).toBe("13.0350,77.5970");
  });

  it("drops invalid or tampered values", () => {
    expect(parseLocation(encodeURIComponent(JSON.stringify({ lat: 200, lng: 77 })))).toBeNull();
    expect(parseLocation("%7Bbroken")).toBeNull();
    expect(locationHeaderFromCookie(undefined)).toBeUndefined();
  });
});

describe("profileFromUpdate", () => {
  const ok = JSON.stringify({ data: { id: "u1", name: "Meera Kapoor", email: "meera@example.com", role: "CUSTOMER" } });
  it("takes the new name from a successful profile save", () => {
    expect(profileFromUpdate("PATCH", "/profile", 200, ok)).toEqual({ name: "Meera Kapoor", email: "meera@example.com" });
  });
  it("ignores other calls, failures and odd bodies", () => {
    expect(profileFromUpdate("GET", "/profile", 200, ok)).toBeNull();
    expect(profileFromUpdate("PATCH", "/profile/referrals", 200, ok)).toBeNull();
    expect(profileFromUpdate("PATCH", "/profile", 422, ok)).toBeNull();
    expect(profileFromUpdate("PATCH", "/profile", 200, "not json")).toBeNull();
    expect(profileFromUpdate("PATCH", "/profile", 200, JSON.stringify({ data: null }))).toBeNull();
  });
});

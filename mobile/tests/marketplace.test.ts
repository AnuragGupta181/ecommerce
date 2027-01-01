import { ApiError } from "@/lib/api";
import { upiLink } from "@/lib/upi";
import { limitedOfferNote, tierBreakdown } from "@/lib/batch-pricing";
import { conflictMessage, isPrepaidOnly, isShopUnavailable, priceChange, shopConflict } from "@/lib/cart-conflict";
import { checkoutMethods, dueNote, payLaterNote } from "@/lib/payment-methods";
import { lastMessageAt, mergeMessages } from "@/lib/chat-thread";
import { reachableDocumentUrl } from "@/lib/document-link";
import { addressOutsideMessage, directionsUrl, areaLabel, areasByDistance, formatDistance, mergePlace, notServedMessage, pincodeMismatchMessage, withPincode, locationHeader, parseLatLng, presetByPincode } from "@/lib/geo";
import type { ChatMessage, Shop } from "@/lib/types";
import { addDays, calendarMonths, describeWeekdays, EVERY_DAY, hasWeekday, maskFromNames, namesFromMask, toggleWeekday, weekdayIndex } from "@/lib/weekdays";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

describe("weekday bitmask (Mon = 1 … Sun = 64)", () => {
  it("round-trips names and masks", () => {
    expect(maskFromNames(["Mon", "Wed", "Sun"])).toBe(1 + 4 + 64);
    expect(namesFromMask(1 + 4 + 64)).toEqual(["Mon", "Wed", "Sun"]);
    expect(maskFromNames([])).toBe(0);
  });

  it("toggles a day on and off", () => {
    const withoutSunday = toggleWeekday(EVERY_DAY, 64);
    expect(hasWeekday(withoutSunday, 64)).toBe(false);
    expect(toggleWeekday(withoutSunday, 64)).toBe(EVERY_DAY);
  });

  it("names common patterns", () => {
    expect(describeWeekdays(EVERY_DAY)).toBe("Every day");
    expect(describeWeekdays(31)).toBe("Weekdays");
    expect(describeWeekdays(96)).toBe("Weekends");
    expect(describeWeekdays(1 + 16)).toBe("Mon, Fri");
  });
});

describe("calendar dates", () => {
  it("adds days across month ends without timezone drift", () => {
    expect(addDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("indexes weekdays Monday first", () => {
    expect(weekdayIndex("2026-10-19")).toBe(0); // Monday
    expect(weekdayIndex("2026-10-18")).toBe(6); // Sunday
  });

  it("lays dates out in Monday-first month grids", () => {
    const [october] = calendarMonths(["2026-10-18", "2026-10-01"]);
    expect(october.month).toBe("2026-10");
    // 1 Oct 2026 is a Thursday: three blank cells before it.
    expect(october.weeks[0].slice(0, 4)).toEqual([null, null, null, "2026-10-01"]);
    expect(october.weeks.every((week) => week.length === 7)).toBe(true);
    expect(calendarMonths(["2026-10-30", "2026-11-02"]).map((month) => month.month)).toEqual(["2026-10", "2026-11"]);
  });
});

describe("location", () => {
  it("formats the X-Location header to four decimals", () => {
    expect(locationHeader({ lat: 13.035012, lng: 77.59714 })).toBe("13.0350,77.5971");
    expect(locationHeader(null)).toBeUndefined();
    expect(locationHeader({ lat: 120, lng: 0 })).toBeUndefined();
  });

  it("parses pasted coordinates and rejects nonsense", () => {
    expect(parseLatLng("12.93, 77.55")).toEqual({ lat: 12.93, lng: 77.55 });
    expect(parseLatLng("12.93 77.55")).toEqual({ lat: 12.93, lng: 77.55 });
    expect(parseLatLng("Hebbal")).toBeNull();
    expect(parseLatLng("91, 10")).toBeNull();
  });

  it("finds served areas by pincode", () => {
    expect(presetByPincode("210431")?.name).toBe("Rath");
    expect(presetByPincode("110001")).toBeUndefined();
  });

  it("names a point after the closest served area", () => {
    expect(areaLabel({ lat: 25.6, lng: 79.57 })).toBe("Rath");
    expect(areaLabel({ lat: 25.53, lng: 79.5 })).toBe("Near Rath");
    expect(areaLabel({ lat: 12.97, lng: 77.59 })).toBeNull();
    expect(withPincode("Rath", "210431")).toBe("Rath 210431");
    expect(withPincode("Rath", null)).toBe("Rath");
  });

  it("offers the nearest areas to someone we do not reach", () => {
    expect(areasByDistance({ lat: 26.45, lng: 80.33 }).map((area) => area.name)[0]).toBe("Hamirpur");
    expect(notServedMessage({ name: "Kanpur", pincode: "208001" })).toContain("(Kanpur 208001)");
    expect(notServedMessage(null)).toContain("to your location yet");
  });

  it("warns about an address outside the served areas, without blocking", () => {
    expect(addressOutsideMessage({ lat: 12.97, lng: 77.59 })).toContain("outside the areas");
    expect(addressOutsideMessage({ lat: 25.6, lng: 79.57 })).toBeNull();
    expect(addressOutsideMessage(null)).toBeNull();
  });

  it("questions a pin far from the typed pincode", () => {
    const rath = { lat: 25.5937, lng: 79.5665 };
    expect(pincodeMismatchMessage(rath, "210301", { lat: 25.9516, lng: 80.1511 })).toContain("km from pincode 210301");
    expect(pincodeMismatchMessage(rath, "210430", { lat: 25.6986, lng: 79.5447 })).toBeNull();
    expect(pincodeMismatchMessage(rath, "210431", null)).toBeNull();
    expect(pincodeMismatchMessage(null, "210431", rath)).toBeNull();
  });

  it("fills empty address fields from a detected place and offers to replace different ones", () => {
    const found = { city: "Gohand", state: "Uttar Pradesh", pincode: "210430" };
    expect(mergePlace({ city: "", state: "", pincode: "" }, found)).toEqual({ filled: found, replacement: null });
    expect(mergePlace({ city: "gohand", state: "", pincode: "210430" }, found).replacement).toBeNull();
    expect(mergePlace({ city: "Rath", state: "", pincode: "210431" }, found)).toEqual({
      filled: { city: "Rath", state: "Uttar Pradesh", pincode: "210431" },
      replacement: found,
    });
    expect(mergePlace({ city: "Rath", state: "", pincode: "" }, { city: null, state: null, pincode: null })).toEqual({
      filled: { city: "Rath", state: "", pincode: "" },
      replacement: null,
    });
  });

  it("never hands back other form fields, such as the old pin", () => {
    const form = { city: "Rath", state: "", pincode: "", lat: 13.035, lng: 77.597 };
    const { filled, replacement } = mergePlace(form, { city: "Gohand", state: "Uttar Pradesh", pincode: "210430" });
    expect(Object.keys(filled)).toEqual(["city", "state", "pincode"]);
    expect(Object.keys(replacement ?? {})).toEqual(["city", "state", "pincode"]);
  });

  it("links to directions only for a real point", () => {
    expect(directionsUrl({ lat: 25.5937, lng: 79.5665 })).toBe("https://www.google.com/maps/dir/?api=1&destination=25.5937,79.5665");
    for (const point of [null, undefined, {}, { lat: 25.5, lng: null }, { lat: 0, lng: 0 }, { lat: 95, lng: 79 }]) expect(directionsUrl(point)).toBeNull();
  });

  it("formats distances for people", () => {
    expect(formatDistance(0.04)).toBe("100 m");
    expect(formatDistance(0.75)).toBe("800 m");
    expect(formatDistance(3.24)).toBe("3.2 km");
    expect(formatDistance(14.6)).toBe("15 km");
    expect(formatDistance(null)).toBeNull();
  });
});

const shop = (vendorName: string): Shop => ({
  branchId: "b",
  branchName: "Main",
  vendorId: "v",
  vendorSlug: "s",
  vendorName,
  logoUrl: null,
  isOpen: true,
  statusMessage: null,
  distanceKm: 1,
  deliveryFee: 1500,
  freeDeliveryAbove: null,
  deliverable: true,
});

describe("one shop per cart", () => {
  it("recognises the conflict and names both shops", () => {
    const error = new ApiError(409, "CART_SHOP_CONFLICT", "Cart has another shop", { cartShop: shop("Sharma Dairy"), newShop: shop("Green Basket") });
    const conflict = shopConflict(error);
    expect(conflict?.cartShop?.vendorName).toBe("Sharma Dairy");
    expect(conflictMessage(conflict!)).toContain("Green Basket");
  });

  it("ignores other errors", () => {
    expect(shopConflict(new ApiError(422, "VALIDATION_ERROR", "Bad"))).toBeNull();
    expect(shopConflict(new Error("boom"))).toBeNull();
    expect(isShopUnavailable(new ApiError(409, "SHOP_UNAVAILABLE", "Closed"))).toBe(true);
    expect(isShopUnavailable(new ApiError(409, "CART_SHOP_CONFLICT", "x"))).toBe(false);
  });

  it("reads the new total from a price change", () => {
    expect(priceChange(new ApiError(409, "PRICE_CHANGED", "Changed", { payable: 46_000 }))).toEqual({ payable: 46_000 });
    expect(priceChange(new ApiError(409, "PRICE_CHANGED", "Changed"))).toEqual({ payable: null });
    expect(priceChange(new ApiError(409, "OUT_OF_STOCK", "Gone"))).toBeNull();
  });
});

const message = (id: string, createdAt: string): ChatMessage => ({ id, body: id, senderRole: "VENDOR", mine: false, createdAt, order: null });

describe("chat polling", () => {
  it("merges new messages once, in time order", () => {
    const first = [message("a", "2026-10-18T10:00:00Z")];
    const merged = mergeMessages(first, [message("c", "2026-10-18T10:02:00Z"), message("a", "2026-10-18T10:00:00Z"), message("b", "2026-10-18T10:01:00Z")]);
    expect(merged.map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(mergeMessages(merged, [])).toBe(merged);
    expect(lastMessageAt(merged)).toBe("2026-10-18T10:02:00Z");
    expect(lastMessageAt([])).toBeUndefined();
  });
});

describe("document links", () => {
  it("re-points a signed link at the API the phone can reach", () => {
    expect(reachableDocumentUrl("http://localhost:4000/api/v1/documents/download?t=abc.def", "http://192.168.1.5:4000/api/v1/")).toBe(
      "http://192.168.1.5:4000/api/v1/documents/download?t=abc.def",
    );
    expect(reachableDocumentUrl("https://cdn.example.com/x.pdf", "http://api")).toBe("https://cdn.example.com/x.pdf");
  });
});

describe("batch prices", () => {
  it("spells out a line that spans prices", () => {
    expect(tierBreakdown([{ quantity: 2, price: 8_000, mrp: 11_000 }, { quantity: 3, price: 10_000, mrp: 11_000 }])).toBe("2 × ₹80 + 3 × ₹100");
    expect(tierBreakdown([{ quantity: 5, price: 10_000, mrp: 11_000 }])).toBeNull();
    expect(tierBreakdown(undefined)).toBeNull();
  });

  it("notes a clearance price that covers only part of the stock", () => {
    expect(limitedOfferNote({ limitedOffer: { quantity: 2, regularPrice: 10_000, regularMrp: 11_000 } })).toBe("Only 2 at this price, then ₹100");
    expect(limitedOfferNote({ limitedOffer: null })).toBeNull();
    expect(limitedOfferNote(null)).toBeNull();
  });
});

describe("pickup payments", () => {
  it("builds a UPI link for the exact amount in rupees", () => {
    const link = upiLink({ upiId: "shop@okicici", payee: "Sharma Store", amount: 12_050, note: "GL261108" });
    expect(link.startsWith("upi://pay?")).toBe(true);
    const params = new URLSearchParams(link.slice("upi://pay?".length));
    expect(params.get("pa")).toBe("shop@okicici");
    expect(params.get("am")).toBe("120.50");
    expect(params.get("cu")).toBe("INR");
  });
});


describe("pay-later risk", () => {
  const open = { pickup: false, payLater: null, codEnabled: true, upiOnDeliveryEnabled: true, upiToShop: true };
  const values = (options: Parameters<typeof checkoutMethods>[0]) => checkoutMethods(options).map((method) => method.value);

  it("offers pay-later and UPI first by default", () => {
    expect(values(open)).toEqual(["COD", "UPI_ON_DELIVERY", "UPI_TO_SHOP"]);
    expect(values({ ...open, codEnabled: false })).toEqual(["UPI_ON_DELIVERY", "UPI_TO_SHOP"]);
    expect(values({ ...open, pickup: true })).toEqual(["PAY_AT_SHOP", "UPI_TO_SHOP"]);
  });

  it("offers only UPI first when pay-later is off, for delivery and pickup", () => {
    const payLater = { reason: "CANCELS" as const, until: "2027-01-10T00:00:00.000Z" };
    expect(values({ ...open, payLater })).toEqual(["UPI_TO_SHOP"]);
    expect(values({ ...open, pickup: true, payLater })).toEqual(["UPI_TO_SHOP"]);
    expect(payLaterNote(payLater)).toContain("paused until");
    expect(payLaterNote({ reason: "SHOP", until: null })).toContain("This shop");
  });

  it("leaves out UPI first when the shop has no UPI ID", () => {
    expect(values({ ...open, upiToShop: false })).toEqual(["COD", "UPI_ON_DELIVERY"]);
    expect(values({ ...open, pickup: true, upiToShop: false })).toEqual(["PAY_AT_SHOP"]);
    expect(values({ ...open, upiToShop: false, payLater: { reason: "SHOP", until: null } })).toEqual([]);
  });

  it("says where the money is still owed", () => {
    expect(dueNote("COD")).toBe("to pay on delivery");
    expect(dueNote("PAY_AT_SHOP")).toBe("to pay at the shop");
    expect(dueNote("UPI_TO_SHOP")).toBe("to pay the shop by UPI");
  });

  it("recognises the server's PREPAID_ONLY refusal", () => {
    expect(isPrepaidOnly(new ApiError(409, "PREPAID_ONLY", "Pay by UPI first"))).toBe(true);
    expect(isPrepaidOnly(new ApiError(409, "PRICE_CHANGED", "Changed"))).toBe(false);
  });
});

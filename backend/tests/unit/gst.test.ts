import { describe, expect, it } from "vitest";
import { invoiceGst } from "../../src/modules/documents/invoice-gst.js";
import { isInterState, isValidGstin, stateCode } from "../../src/modules/gst/gst-identity.js";
import { assertGstReady, gstStatusAfterEdit, mayShip, orderLineGst } from "../../src/modules/gst/gst.service.js";

describe("GST identity", () => {
  it("checks the GSTIN shape and its check digit", () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true);
    expect(isValidGstin("27AAPFU0939F1ZW")).toBe(false);
    expect(isValidGstin("27AAPFU0939F1Z")).toBe(false);
    expect(isValidGstin("HELLO")).toBe(false);
  });

  it("reads the ways people type a state", () => {
    expect(stateCode(" U.P ")).toBeNull();
    expect(stateCode("UP")).toBe("09");
    expect(stateCode("uttar  pradesh")).toBe("09");
    expect(stateCode("Jammu & Kashmir")).toBe("01");
    expect(stateCode("")).toBeNull();
  });

  it("calls a sale interstate only when both states are known and differ", () => {
    expect(isInterState("UP", "Uttar Pradesh")).toBe(false);
    expect(isInterState("UP", "Delhi")).toBe(true);
    expect(isInterState("UP", "Dehli")).toBe(false);
  });

  it("keeps shops without regular GST inside their state", () => {
    expect(mayShip("UNREGISTERED", "UP", "Delhi")).toBe(false);
    expect(mayShip("COMPOSITION", "UP", "Delhi")).toBe(false);
    expect(mayShip("REGULAR", "UP", "Delhi")).toBe(true);
    expect(mayShip("UNREGISTERED", "UP", "UP")).toBe(true);
  });

  it("lets a shop be approved only with the number its GST type needs", () => {
    const shop = { gstScheme: "UNREGISTERED" as const, gstin: null, gstEnrolmentNo: null };
    expect(() => assertGstReady(shop)).toThrow(/enrolment number/);
    expect(() => assertGstReady({ ...shop, gstEnrolmentNo: "09ABC123XYZ" })).not.toThrow();
    expect(() => assertGstReady({ ...shop, gstScheme: "REGULAR" })).toThrow(/no GSTIN/);
    expect(() => assertGstReady({ ...shop, gstin: "27AAPFU0939F1ZV" })).toThrow(/GST type/);
  });
});

describe("GST on products and order lines", () => {
  const product = { gstRateBps: 500, hsnCode: "1006", gstStatus: "CONFIRMED" as const };

  it("sends a shop's rate change back to the admin, and leaves other edits alone", () => {
    expect(gstStatusAfterEdit(product, { gstRateBps: 0 }, true)).toBe("NEEDS_REVIEW");
    expect(gstStatusAfterEdit(product, { gstRateBps: 500, hsnCode: "1006" }, true)).toBeUndefined();
    expect(gstStatusAfterEdit(product, {}, false)).toBeUndefined();
    expect(gstStatusAfterEdit({ ...product, gstStatus: "NEEDS_REVIEW" }, { gstRateBps: 500 }, false)).toBe("CONFIRMED");
  });

  it("backs the tax out of an inclusive price for regular shops only", () => {
    expect(orderLineGst(10_500, product, "REGULAR")).toEqual({ hsnCode: "1006", gstRateBps: 500, taxable: 10_000, tax: 500 });
    expect(orderLineGst(10_500, product, "UNREGISTERED")).toMatchObject({ taxable: 10_500, tax: 0 });
  });

  it("never records a silent 0% for a product without a rate", () => {
    expect(orderLineGst(10_500, { ...product, gstRateBps: 0, gstStatus: "UNSET" }, "REGULAR")).toMatchObject({ gstRateBps: null, taxable: null, tax: null });
  });
});

describe("invoice titles and tax rows", () => {
  const line = { hsnCode: "1006", gstRateBps: 500, taxable: 10_001, tax: 501 };
  const order = { gstScheme: "REGULAR" as const, vendorGstin: "27AAPFU0939F1ZV", interState: false, items: [line] };

  it("prints CGST and SGST inside the state and IGST across states", () => {
    expect(invoiceGst(order)).toMatchObject({ title: "Tax invoice", taxRows: [["Taxable value (goods)", 10_001], ["CGST", 250], ["SGST", 251]] });
    expect(invoiceGst({ ...order, interState: true }).taxRows[1]).toEqual(["IGST", 501]);
  });

  it("falls back to a plain invoice when a rate or the GSTIN is missing, and for old orders", () => {
    expect(invoiceGst({ ...order, items: [line, { ...line, taxable: null, tax: null }] })).toMatchObject({ title: "Invoice", showGst: false });
    expect(invoiceGst({ ...order, vendorGstin: null }).title).toBe("Invoice");
    expect(invoiceGst({ ...order, gstScheme: null }).title).toBe("Invoice");
  });

  it("shows no tax for composition and unregistered shops", () => {
    expect(invoiceGst({ ...order, gstScheme: "COMPOSITION" })).toMatchObject({ title: "Bill of supply", taxRows: [] });
    expect(invoiceGst({ ...order, gstScheme: "UNREGISTERED" })).toMatchObject({ title: "Bill", taxRows: [] });
  });
});

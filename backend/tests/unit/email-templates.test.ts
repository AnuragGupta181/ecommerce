import { describe, expect, it } from "vitest";
import { emails, renderEmail, renderText } from "../../src/integrations/notify/templates.js";
import { samples } from "../../scripts/email-samples.js";

const brand = { storeName: "GroLo India", supportEmail: "support@groloindia.com" };

describe("email templates", () => {
  it("has a sample for every template, so the preview and these checks miss none", () => {
    const all = Object.entries(emails).flatMap(([topic, group]) =>
      Object.entries(group)
        .filter(([, value]) => typeof value === "function" && !["itemsText", "returnResult"].includes(value.name))
        .map(([name]) => `${topic}.${name}`),
    );
    expect(Object.keys(samples).sort()).toEqual(all.sort());
  });

  it.each(Object.entries(samples))("%s renders a full subject, text and HTML", (_name, content) => {
    const { subject, text, html } = renderEmail(brand, content);
    for (const part of [subject, text, html]) expect(part).not.toMatch(/undefined|null|NaN|\[object/);
    expect(subject).not.toContain("\n");
    expect(text).toContain(content.heading);
    expect(html).toContain("support@groloindia.com");
  });

  it("escapes what customers type", () => {
    const { html } = renderEmail(brand, emails.support.chatMessageVendor("<b>Eve</b>", '<img src=x onerror="alert(1)">', "https://portal.example.com"));
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>Eve");
  });

  it("marks codes and private links as sensitive, and keeps a stranger's words out of the sign-up email", () => {
    expect(emails.account.signupCode("GroLo", "123456").sensitive).toBe(true);
    expect(emails.account.passwordResetCode("GroLo", "Asha", "123456").sensitive).toBe(true);
    expect(emails.subscriptions.riderScheduleLink("Aman", "Shop", "https://x.example/r/token").sensitive).toBe(true);
    expect(emails.account.signupCode.length).toBe(2);
  });

  it("asks the rider to collect only what is still owed", () => {
    const base = {
      orderNumber: "O-1",
      payable: 50_000,
      paymentMethod: "COD" as const,
      shippingAddress: { name: "A", phone: "1", line1: "x", city: "c", state: "s", pincode: "1" },
      items: [],
      user: { name: "A", email: "a@example.com", phone: null },
    };
    const rider = { name: "R", phone: "2", whatsapp: null, email: null, vehicleType: "BIKE", vehicleNumber: null };
    const collect = (extra: object) => renderText(emails.orders.riderAssignedRider({ ...base, ...extra }, rider));
    expect(collect({})).toMatch(/Collect: ₹500(\.00)? \(Cash on Delivery\)/);
    expect(collect({ membershipUsed: 20_000 })).toMatch(/Collect: ₹300(\.00)? \(Cash on Delivery\)/);
    expect(collect({ paymentStatus: "PAID", paymentMethod: "UPI_TO_SHOP" })).toContain("Collect: Nothing, already paid");
  });
});

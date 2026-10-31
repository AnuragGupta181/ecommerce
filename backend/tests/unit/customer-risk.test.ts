import { describe, expect, it } from "vitest";
import { codRisk, payLaterBlock, type CancelEvent } from "../../src/modules/customers/customer-risk.js";

const NOW = new Date("2026-11-20T12:00:00Z");
const daysAgo = (days: number, minutes = 0) => new Date(NOW.getTime() - days * 86_400_000 - minutes * 60_000);
const cancel = (cause: CancelEvent["cause"], days: number, minutesAfterPlacing = 60): CancelEvent => ({
  cause,
  cancelledAt: daysAgo(days),
  placedAt: daysAgo(days, minutesAfterPlacing),
});

describe("codRisk", () => {
  it("starts clean", () => {
    expect(codRisk([], NOW)).toEqual({ strikes: 0, refusals: 0, level: "NONE", blockUntil: null });
  });

  it("watches at two cancels and turns pay-later off at three", () => {
    expect(codRisk([cancel("CUSTOMER", 1), cancel("CUSTOMER", 2)], NOW).level).toBe("WATCH");
    const off = codRisk([cancel("CUSTOMER", 1), cancel("NOT_COLLECTED", 5), cancel("CUSTOMER", 9)], NOW);
    expect(off).toMatchObject({ strikes: 3, level: "COD_OFF" });
  });

  it("turns pay-later off after one refusal at the door", () => {
    expect(codRisk([cancel("REFUSED", 3)], NOW)).toMatchObject({ refusals: 1, level: "COD_OFF" });
  });

  it("keeps it off for 60 days after the last strike", () => {
    const risk = codRisk([cancel("CUSTOMER", 10), cancel("CUSTOMER", 4), cancel("CUSTOMER", 7)], NOW);
    expect(risk.blockUntil).toEqual(new Date(daysAgo(4).getTime() + 60 * 86_400_000));
  });

  it("ignores the shop's cancels, quick changes of mind and anything older than 30 days", () => {
    const risk = codRisk([cancel("SHOP", 1), cancel("SHOP", 2), cancel("CUSTOMER", 3, 4), cancel("CUSTOMER", 31), cancel("REFUSED", 40), cancel(null, 1)], NOW);
    expect(risk).toEqual({ strikes: 0, refusals: 0, level: "NONE", blockUntil: null });
  });

  it("counts a cancel exactly at the grace limit", () => {
    expect(codRisk([cancel("CUSTOMER", 1, 5)], NOW).strikes).toBe(1);
  });
});

describe("payLaterBlock", () => {
  const clean = { isDefaulter: false, codBlockedUntil: null, shopBlocked: false };

  it("allows pay-later by default and once a block has run out", () => {
    expect(payLaterBlock(clean, NOW)).toBeNull();
    expect(payLaterBlock({ ...clean, codBlockedUntil: daysAgo(1) }, NOW)).toBeNull();
  });

  it("names the strongest reason first", () => {
    const until = new Date(NOW.getTime() + 86_400_000);
    expect(payLaterBlock({ isDefaulter: true, shopBlocked: true, codBlockedUntil: until }, NOW)).toEqual({ reason: "DEFAULTER", until: null });
    expect(payLaterBlock({ ...clean, shopBlocked: true, codBlockedUntil: until }, NOW)).toEqual({ reason: "SHOP", until: null });
    expect(payLaterBlock({ ...clean, codBlockedUntil: until }, NOW)).toEqual({ reason: "CANCELS", until });
  });
});

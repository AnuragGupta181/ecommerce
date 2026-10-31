import { describe, expect, it } from "vitest";
import { activityOf, vipThreshold, visitStats, type Purchase } from "../../src/modules/customers/customer-tags.js";

const NOW = new Date("2026-11-20T12:00:00+05:30");
const daysAgo = (days: number, hours = 0) => new Date(NOW.getTime() - days * 86_400_000 - hours * 3_600_000);
const buys = (...days: number[]): Purchase[] => days.map((day) => ({ at: daysAgo(day), amount: 10_000 }));
const range = (purchases: Purchase[], firstAt = purchases.reduce((a, p) => (p.at < a ? p.at : a), NOW)) => ({
  firstAt,
  lastAt: purchases.reduce((a, p) => (p.at > a ? p.at : a), firstAt),
});
const tag = (purchases: Purchase[], firstAt?: Date) => activityOf(visitStats(purchases, range(purchases, firstAt), NOW), NOW);
const longAgo = daysAgo(400);

describe("visitStats", () => {
  it("counts shop days in IST, so two bills on one day are one visit", () => {
    const late = new Date("2026-11-19T23:30:00+05:30");
    const early = new Date("2026-11-19T00:15:00+05:30");
    const stats = visitStats([{ at: late, amount: 100 }, { at: early, amount: 200 }], { firstAt: early, lastAt: late }, NOW);
    expect(stats).toMatchObject({ days30: 1, visits90: 1, spend90: 300 });
  });

  it("splits the last 30 days from the 30 before and sums 90 days of spend", () => {
    const stats = visitStats(buys(1, 2, 35, 40, 70, 95), { firstAt: longAgo, lastAt: daysAgo(1) }, NOW);
    expect(stats).toMatchObject({ days30: 2, daysPrev30: 2, visits90: 5, spend90: 50_000 });
  });
});

describe("activityOf", () => {
  const everyDay = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  it("calls a first purchase in the last 30 days New, even for a daily buyer", () => {
    expect(tag(buys(3))).toBe("NEW");
    expect(tag(buys(...everyDay(1, 25)))).toBe("NEW");
  });

  it("tags Daily at 20 days, Active at 4 and Occasional below", () => {
    expect(tag(buys(...everyDay(1, 20)), longAgo)).toBe("DAILY");
    expect(tag(buys(1, 5, 9, 14), longAgo)).toBe("ACTIVE");
    expect(tag(buys(2, 20), longAgo)).toBe("OCCASIONAL");
  });

  it("tags Slipping when a regular comes half as often or stays away 15 days", () => {
    expect(tag(buys(2, 9, 35, 40, 45, 50), longAgo)).toBe("SLIPPING");
    expect(tag(buys(16, 20, 25, 28, 35, 40, 45, 50), longAgo)).toBe("SLIPPING");
    expect(tag(buys(2, 5, 9, 14, 35, 40, 45, 50), longAgo)).toBe("ACTIVE");
  });

  it("tags Lost after 60 days without a purchase, before anything else", () => {
    expect(tag(buys(61, 62, 63, 64, 65), longAgo)).toBe("LOST");
    expect(tag([], longAgo)).toBe("LOST");
  });
});

describe("vipThreshold", () => {
  it("is the top 10% of spend, at least one customer, ignoring zero spend", () => {
    expect(vipThreshold([])).toBeNull();
    expect(vipThreshold([0, 0])).toBeNull();
    expect(vipThreshold([500, 100, 300])).toBe(500);
    expect(vipThreshold(Array.from({ length: 20 }, (_, i) => (i + 1) * 100))).toBe(1_900);
  });
});

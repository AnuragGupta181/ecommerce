import { instalmentLabel, pauseEndOptions, planPriceLabel, scheduleDates, showInstalments, subscriptionLine, todayInIndia } from "@/lib/subscriptions";
import { formatDay, formatMonth, todayIso, upcomingDates } from "@/lib/weekdays";

describe("subscription helpers", () => {
  it("labels a plan price with the server's per-day figure", () => {
    expect(planPriceLabel({ period: "WEEKLY", pricePerDelivery: 5400, deliveryFee: 500, deliveryFeeMode: "PER_DELIVERY" })).toBe("Weekly · ₹54/day");
    expect(planPriceLabel({ period: "MONTHLY", pricePerDelivery: 5000, deliveryFee: 0, deliveryFeeMode: "PER_PERIOD" })).toBe("Monthly · ₹50/day · free delivery");
  });

  it("reads today in India, not in the server's timezone", () => {
    // 20:00 UTC on 19 Oct is 01:30 IST on 20 Oct.
    expect(todayInIndia(new Date("2026-10-19T20:00:00Z"))).toBe("2026-10-20");
    expect(todayInIndia(new Date("2026-10-19T18:00:00Z"))).toBe("2026-10-19");
  });

  it("words the list card like the app", () => {
    expect(subscriptionLine({ status: "ACTIVE", nextDelivery: "2026-10-20", slot: "6-7 am" })).toBe("Next: Tue, 20 Oct, 6-7 am");
    expect(subscriptionLine({ status: "ACTIVE", nextDelivery: "2026-10-20", slot: null })).toBe("Next: Tue, 20 Oct");
    expect(subscriptionLine({ status: "ACTIVE", nextDelivery: null, slot: null })).toBe("No more deliveries");
    expect(subscriptionLine({ status: "CANCELLED", nextDelivery: "2026-10-20", slot: null })).toBe("Cancelled");
    expect(subscriptionLine({ status: "COMPLETED", nextDelivery: null, slot: null })).toBe("Completed");
  });

  it("shows instalments only when they add something", () => {
    expect(showInstalments(1, "END_OF_PERIOD")).toBe(false);
    expect(showInstalments(1, "UPFRONT")).toBe(true);
    expect(showInstalments(2, "END_OF_PERIOD")).toBe(true);
  });

  it("names every instalment status in plain words", () => {
    expect(instalmentLabel("PARTLY_PAID")).toBe("partly paid");
    expect(instalmentLabel("OVERDUE")).toBe("overdue");
  });

  it("offers pause end dates on or after the start", () => {
    const days = ["2026-10-20", "2026-10-21", "2026-10-22"];
    expect(pauseEndOptions(days, undefined)).toEqual(days);
    expect(pauseEndOptions(days, "2026-10-21")).toEqual(["2026-10-21", "2026-10-22"]);
  });

  it("merges scheduled and skipped quote dates in order", () => {
    expect(scheduleDates({ dates: ["2026-10-22", "2026-10-20"], skipped: ["2026-10-21", "2026-10-20"] })).toEqual(["2026-10-20", "2026-10-21", "2026-10-22"]);
  });
});

describe("weekday dates for the plan page", () => {
  it("lists consecutive start dates across a month end", () => {
    expect(upcomingDates("2026-10-30", 4)).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
  });

  it("formats calendar dates without timezone drift", () => {
    expect(formatDay("2026-10-20")).toBe("Tue, 20 Oct");
    expect(formatMonth("2026-10")).toBe("October 2026");
  });

  it("reads today as a local calendar date", () => {
    expect(todayIso(new Date(2026, 9, 20, 23, 30))).toBe("2026-10-20");
  });
});

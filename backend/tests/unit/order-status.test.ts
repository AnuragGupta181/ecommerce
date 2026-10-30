import { describe, expect, it } from "vitest";
import { canCustomerCancel, canRequestReturn, canTransition, canTransitionFor, pickupAction } from "../../src/modules/orders/order-status.js";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("order status machine", () => {
  it("allows the forward fulfilment path", () => {
    expect(canTransition("PLACED", "CONFIRMED")).toBe(true);
    expect(canTransition("CONFIRMED", "PACKED")).toBe(true);
    expect(canTransition("PACKED", "RIDER_ASSIGNED")).toBe(true);
    expect(canTransition("RIDER_ASSIGNED", "OUT_FOR_DELIVERY")).toBe(true);
    expect(canTransition("OUT_FOR_DELIVERY", "DELIVERED")).toBe(true);
  });

  it("rejects skipping dispatch and moving terminal orders", () => {
    expect(canTransition("PLACED", "DELIVERED")).toBe(false);
    expect(canTransition("PACKED", "OUT_FOR_DELIVERY")).toBe(false);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
  });

  it("only lets customers cancel before dispatch", () => {
    expect(canCustomerCancel("PLACED")).toBe(true);
    expect(canCustomerCancel("PACKED")).toBe(true);
    expect(canCustomerCancel("RIDER_ASSIGNED")).toBe(false);
    expect(canCustomerCancel("DELIVERED")).toBe(false);
  });

  it("allows returns only inside the return window", () => {
    const now = new Date("2026-10-10T12:00:00Z");
    const deliveredRecently = new Date(now.getTime() - 3 * DAY_MS);
    const deliveredLongAgo = new Date(now.getTime() - 8 * DAY_MS);
    expect(canRequestReturn("DELIVERED", deliveredRecently, 7, now)).toBe(true);
    expect(canRequestReturn("DELIVERED", deliveredLongAgo, 7, now)).toBe(false);
    expect(canRequestReturn("DELIVERED", deliveredRecently, 0, now)).toBe(false);
    expect(canRequestReturn("OUT_FOR_DELIVERY", deliveredRecently, 7, now)).toBe(false);
  });
});

describe("pickup orders", () => {
  it("keeps pickup and delivery steps apart", () => {
    expect(canTransitionFor("PICKUP", "PACKED", "READY_FOR_PICKUP")).toBe(true);
    expect(canTransitionFor("PICKUP", "READY_FOR_PICKUP", "DELIVERED")).toBe(true);
    expect(canTransitionFor("PICKUP", "PACKED", "RIDER_ASSIGNED")).toBe(false);
    expect(canTransitionFor("DELIVERY", "PACKED", "READY_FOR_PICKUP")).toBe(false);
    // A pickup changed to delivery leaves the shelf with a rider.
    expect(canTransitionFor("DELIVERY", "READY_FOR_PICKUP", "RIDER_ASSIGNED")).toBe(true);
    expect(canCustomerCancel("READY_FOR_PICKUP")).toBe(true);
  });

  const policy = { unpaidReminderMins: 120, unpaidCancelMins: 240, paidReminderHours: 24, paidHoldHours: 48 };
  const at = (hoursAgo: number) => new Date(Date.UTC(2026, 10, 10, 12) - hoursAgo * 3_600_000);
  const now = at(0);

  it("reminds, then cancels, an unpaid pickup counted from when it was placed", () => {
    const base = { paid: false, readyAt: null, remindedAt: null, overdueAt: null };
    expect(pickupAction({ ...base, placedAt: at(1) }, policy, now)).toBeNull();
    expect(pickupAction({ ...base, placedAt: at(2.5) }, policy, now)).toBe("REMIND");
    expect(pickupAction({ ...base, placedAt: at(2.5), remindedAt: at(0.4) }, policy, now)).toBeNull();
    expect(pickupAction({ ...base, placedAt: at(4) }, policy, now)).toBe("CANCEL");
  });

  it("never cancels a paid pickup: reminds after a day, then asks the shop to deliver", () => {
    const base = { paid: true, placedAt: at(80), remindedAt: null, overdueAt: null };
    expect(pickupAction({ ...base, readyAt: null }, policy, now)).toBeNull();
    expect(pickupAction({ ...base, readyAt: at(25) }, policy, now)).toBe("REMIND");
    expect(pickupAction({ ...base, readyAt: at(49) }, policy, now)).toBe("OVERDUE");
    expect(pickupAction({ ...base, readyAt: at(49), overdueAt: at(1), remindedAt: at(20) }, policy, now)).toBeNull();
  });
});


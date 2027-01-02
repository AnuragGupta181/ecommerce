import { describe, expect, it } from "vitest";
import { canCustomerCancel, canTransition, canTransitionFor, pickupAction } from "../../src/modules/orders/order-status.js";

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

  it("takes an order with a return back to delivered, and never restarts a returned one", () => {
    expect(canTransition("DELIVERED", "RETURN_REQUESTED")).toBe(true);
    expect(canTransition("RETURN_REQUESTED", "DELIVERED")).toBe(true);
    expect(canTransition("RETURNED", "DELIVERED")).toBe(false);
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


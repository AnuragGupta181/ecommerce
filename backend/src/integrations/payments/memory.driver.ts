import { GatewayRejected, type GatewayPayment, type GatewayRefund, type PaymentGateway } from "./payment-gateway.port.js";

/** Stand-in for tests: keeps orders, payments and refunds in this process. */
export class MemoryGateway implements PaymentGateway {
  readonly keyId = "rzp_test_memory";
  readonly orders = new Map<string, { amount: number; receipt: string }>();
  readonly payments: GatewayPayment[] = [];
  readonly refunds = new Map<string, GatewayRefund>();
  /** Makes the next refund call fail: refused by the gateway, or lost on the way. */
  failNextRefund: "rejected" | "network" | null = null;
  private sequence = 0;

  private nextId(prefix: string) {
    this.sequence += 1;
    return `${prefix}_mem${Date.now().toString(36)}${this.sequence}`;
  }

  async createOrder({ amount, receipt }: { amount: number; receipt: string }) {
    const id = this.nextId("order");
    this.orders.set(id, { amount, receipt });
    return { id };
  }

  async paymentsOf(gatewayOrderId: string) {
    return this.payments.filter((payment) => payment.orderId === gatewayOrderId);
  }

  async refund({ paymentId, idempotencyKey }: { paymentId: string; amount: number; idempotencyKey: string }) {
    const failure = this.failNextRefund;
    this.failNextRefund = null;
    if (failure === "rejected") throw new GatewayRejected("Your account does not have enough balance");
    const made = this.refunds.get(idempotencyKey) ?? { id: this.nextId("rfnd"), paymentId, status: "pending" as const };
    this.refunds.set(idempotencyKey, made);
    if (failure === "network") throw new Error("socket hang up");
    return made;
  }

  /** What the customer does in the checkout window. */
  pay(gatewayOrderId: string, overrides: Partial<GatewayPayment> = {}): GatewayPayment {
    const amount = this.orders.get(gatewayOrderId)?.amount ?? 0;
    const payment: GatewayPayment = { id: this.nextId("pay"), orderId: gatewayOrderId, amount, currency: "INR", status: "captured", method: "upi", fee: Math.round(amount * 0.0236), tax: Math.round(amount * 0.0036), error: null, ...overrides };
    this.payments.push(payment);
    return payment;
  }
}

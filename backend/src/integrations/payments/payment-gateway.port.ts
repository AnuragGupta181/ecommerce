/** A payment as the gateway reports it. Amounts are paise; `fee` includes the GST in `tax`. */
export type GatewayPayment = {
  id: string;
  orderId: string | null;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method: string | null;
  fee: number | null;
  tax: number | null;
  error: string | null;
};

export type GatewayRefund = { id: string; paymentId: string; status: "pending" | "processed" | "failed" };

/** The gateway refused the request (4xx), so nothing happened there. Anything else may have gone through. */
export class GatewayRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GatewayRejected";
  }
}

export interface PaymentGateway {
  /** Public key the checkout window opens with. */
  readonly keyId: string;
  createOrder(input: { amount: number; receipt: string; notes: Record<string, string> }): Promise<{ id: string }>;
  paymentsOf(gatewayOrderId: string): Promise<GatewayPayment[]>;
  /** Full refund. The same key returns the first refund instead of making another. */
  refund(input: { paymentId: string; amount: number; idempotencyKey: string }): Promise<GatewayRefund>;
}

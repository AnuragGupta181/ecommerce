import { z } from "zod";
import { GatewayRejected, type GatewayPayment, type PaymentGateway } from "./payment-gateway.port.js";

const BASE_URL = "https://api.razorpay.com/v1";
const TIMEOUT_MS = 10_000;

/** A payment entity, the same in API answers and webhooks. */
export const razorpayPayment = z
  .object({
    id: z.string(),
    order_id: z.string().nullish(),
    amount: z.number().int(),
    currency: z.string(),
    status: z.enum(["created", "authorized", "captured", "refunded", "failed"]),
    method: z.string().nullish(),
    fee: z.number().int().nullish(),
    tax: z.number().int().nullish(),
    error_description: z.string().nullish(),
  })
  .transform(
    (row): GatewayPayment => ({
      id: row.id,
      orderId: row.order_id ?? null,
      amount: row.amount,
      currency: row.currency,
      status: row.status,
      method: row.method ?? null,
      fee: row.fee ?? null,
      tax: row.tax ?? null,
      error: row.error_description ?? null,
    }),
  );

export const razorpayRefund = z
  .object({ id: z.string(), payment_id: z.string(), status: z.enum(["pending", "processed", "failed"]) })
  .transform((row) => ({ id: row.id, paymentId: row.payment_id, status: row.status }));

const errorBody = z.object({ error: z.object({ description: z.string() }) });

/** Razorpay's REST API. Docs: https://razorpay.com/docs/api/orders/ and /api/refunds/ */
export class RazorpayGateway implements PaymentGateway {
  private readonly authorization: string;

  constructor(
    readonly keyId: string,
    keySecret: string,
  ) {
    this.authorization = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
  }

  async createOrder(input: { amount: number; receipt: string; notes: Record<string, string> }) {
    return z.object({ id: z.string() }).parse(await this.request("POST", "/orders", { ...input, currency: "INR" }));
  }

  async paymentsOf(gatewayOrderId: string) {
    return z.object({ items: z.array(razorpayPayment) }).parse(await this.request("GET", `/orders/${encodeURIComponent(gatewayOrderId)}/payments`)).items;
  }

  async refund({ paymentId, amount, idempotencyKey }: { paymentId: string; amount: number; idempotencyKey: string }) {
    return razorpayRefund.parse(
      await this.request("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount, speed: "normal" }, { "X-Refund-Idempotency": idempotencyKey }),
    );
  }

  private async request(method: "GET" | "POST", path: string, body?: object, headers: Record<string, string> = {}): Promise<unknown> {
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: { Authorization: this.authorization, ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return res.json();
    const parsed = errorBody.safeParse(await res.json().catch(() => null));
    const message = `Razorpay ${res.status}: ${parsed.success ? parsed.data.error.description : "no details"}`;
    // 409 is "the same request is still running" and 429 "slow down": neither is a final no.
    if (res.status >= 400 && res.status < 500 && res.status !== 409 && res.status !== 429) throw new GatewayRejected(message);
    throw new Error(message);
  }
}

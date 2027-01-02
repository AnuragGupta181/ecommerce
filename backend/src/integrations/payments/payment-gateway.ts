import { env, isTest } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { MemoryGateway } from "./memory.driver.js";
import type { PaymentGateway } from "./payment-gateway.port.js";
import { RazorpayGateway } from "./razorpay.driver.js";

/** Tests never reach Razorpay, even when .env carries keys. */
export const memoryGateway = isTest ? new MemoryGateway() : null;

const gateway: PaymentGateway | null =
  memoryGateway ?? (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET ? new RazorpayGateway(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET) : null);

export const gatewayConfigured = gateway !== null;

export function paymentGateway(): PaymentGateway {
  if (!gateway) throw AppError.serviceUnavailable("Online payment is not available right now");
  return gateway;
}

/** The two secrets that prove a message came from Razorpay. */
export function gatewaySecrets() {
  if (!env.RAZORPAY_KEY_SECRET || !env.RAZORPAY_WEBHOOK_SECRET) throw AppError.serviceUnavailable("Online payment is not configured");
  return { checkout: env.RAZORPAY_KEY_SECRET, webhook: env.RAZORPAY_WEBHOOK_SECRET };
}

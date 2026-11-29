import { formatINR } from "./format";
import type { PaymentMethod, PlacedOrder } from "./types";

export function orderSuccessHref(order: PlacedOrder, method: PaymentMethod): string {
  const params = new URLSearchParams({ id: order.id, orderNumber: order.orderNumber, payable: String(order.payable), coins: String(order.coinsToEarn), method });
  return `/order-success?${params.toString()}`;
}

const METHODS: readonly PaymentMethod[] = ["COD", "UPI_ON_DELIVERY", "PAY_AT_SHOP", "UPI_TO_SHOP"];

export type OrderSuccess = { id: string; orderNumber: string; payable: number; coins: number; method: PaymentMethod };

/** Reads the success page's params; anything missing or odd returns null (the page then points to orders). */
export function parseOrderSuccess(params: Record<string, string | string[] | undefined>): OrderSuccess | null {
  const one = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const id = one("id");
  const orderNumber = one("orderNumber");
  const payable = Number(one("payable"));
  const method = one("method") as PaymentMethod | undefined;
  if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || !orderNumber || !Number.isFinite(payable) || payable < 0) return null;
  return { id, orderNumber: orderNumber.slice(0, 40), payable, coins: Math.max(0, Number(one("coins")) || 0), method: method && METHODS.includes(method) ? method : "COD" };
}

/** What happens next with the money, in the shopper's words. */
export function paymentNextStep(success: Pick<OrderSuccess, "payable" | "method">): string {
  const amount = formatINR(success.payable);
  switch (success.method) {
    case "UPI_TO_SHOP":
      return `Pay ${amount} to the shop by UPI from your order page. The shop sends it once the money arrives.`;
    case "PAY_AT_SHOP":
      return `${amount} to pay at the shop when you collect.`;
    case "UPI_ON_DELIVERY":
      return `${amount} to pay by UPI when it reaches you.`;
    default:
      return `${amount} to pay on delivery.`;
  }
}

import { formatDate } from "./format";
import type { PayLaterBlock, PaymentMethod } from "./types";

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  COD: "Cash on delivery",
  UPI_ON_DELIVERY: "UPI on delivery",
  PAY_AT_SHOP: "Pay at the shop",
  UPI_TO_SHOP: "UPI to the shop",
};

export type MethodOption = { value: PaymentMethod; label: string; description: string };

const UPI_FIRST: MethodOption = { value: "UPI_TO_SHOP", label: "Pay the shop by UPI now", description: "Pay from the order page; the shop confirms it" };

/**
 * The ways this customer may pay for this order. The server decides who may pay later
 * (quote `payLater`) and checks again when the order is placed.
 */
export function checkoutMethods(options: { pickup: boolean; payLater: PayLaterBlock | null; codEnabled: boolean; upiOnDeliveryEnabled: boolean; upiToShop: boolean }): MethodOption[] {
  // A shop without a UPI ID cannot be paid first; the server refuses UPI_TO_SHOP for it (quote `upiToShop`).
  const upiFirst = (option: MethodOption): MethodOption[] => (options.upiToShop ? [option] : []);
  if (options.payLater) return upiFirst(UPI_FIRST);
  if (options.pickup) return [{ value: "PAY_AT_SHOP", label: "Pay at the shop", description: "Cash or UPI when you collect" }, ...upiFirst(UPI_FIRST)];
  return [
    ...(options.codEnabled ? [{ value: "COD" as const, label: "Cash on delivery", description: "Pay in cash when your order arrives" }] : []),
    ...(options.upiOnDeliveryEnabled ? [{ value: "UPI_ON_DELIVERY" as const, label: "UPI on delivery", description: "Scan and pay the rider at your door" }] : []),
    ...upiFirst({ ...UPI_FIRST, description: "Pay from the order page; the shop sends it once the money arrives" }),
  ];
}

/** Why only UPI-first is offered, in the customer's words. */
export function payLaterNote(block: PayLaterBlock): string {
  if (block.reason === "CANCELS") return `After a few cancelled orders, pay-later is paused${block.until ? ` until ${formatDate(block.until)}` : ""}. Please pay the shop by UPI first.`;
  if (block.reason === "SHOP") return "This shop asks you to pay by UPI before it sends your order.";
  return "Pay-later is off on your account. Please pay the shop by UPI first.";
}

/** What is still owed after the order is placed, for the confirmation line. */
export function dueNote(method: PaymentMethod): string {
  if (method === "PAY_AT_SHOP") return "to pay at the shop";
  if (method === "UPI_TO_SHOP") return "to pay the shop by UPI";
  return "to pay on delivery";
}

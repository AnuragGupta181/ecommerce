/** UPI deep link a payment app opens: payee, shop name, amount in rupees, note. Amounts are paise. */
export function upiLink({ upiId, payee, amount, note }: { upiId: string; payee: string; amount: number; note: string }): string {
  const params = new URLSearchParams({ pa: upiId, pn: payee, am: (amount / 100).toFixed(2), cu: "INR", tn: note });
  return `upi://pay?${params.toString()}`;
}

/**
 * What the shopper still owes the shop. A membership payment leaves `payable` alone and is
 * recorded as `membershipUsed` (orders.service: toPay = payable - membershipUsed), so UPI links
 * and "pay at the shop" copy must ask only for the rest. Copy of web/lib/orders.ts `amountDue`.
 */
export function amountDue(order: { payable: number; membershipUsed?: number }): number {
  return Math.max(0, order.payable - (order.membershipUsed ?? 0));
}

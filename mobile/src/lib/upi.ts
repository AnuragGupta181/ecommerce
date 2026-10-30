/** UPI deep link a payment app opens: payee, shop name, amount in rupees, note. Amounts are paise. */
export function upiLink({ upiId, payee, amount, note }: { upiId: string; payee: string; amount: number; note: string }): string {
  const params = new URLSearchParams({ pa: upiId, pn: payee, am: (amount / 100).toFixed(2), cu: "INR", tn: note });
  return `upi://pay?${params.toString()}`;
}

/** Pure counter accounting: what a shift should hold and what a return refunds. Money is paise. */

export type ShiftTakings = {
  openingCash: number;
  /** Bill payments in the shift, by mode. */
  payments: { mode: "CASH" | "UPI" | "COINS" | "OTHER" | "MEMBERSHIP"; amount: number }[];
  /** Cash change handed back on bills (cash tendered above the cash part is not takings). */
  refunds: { mode: "CASH" | "UPI" | "COINS" | "EXCHANGE"; amount: number }[];
  /** Pickup orders paid at the counter in the shift. */
  pickups: { mode: "CASH" | "UPI"; amount: number }[];
  /** Membership money at the counter: deposits taken (positive) and refunds paid (negative). */
  memberships?: { mode: "CASH" | "UPI"; amount: number }[];
};

export type ShiftExpected = {
  cash: number;
  upi: number;
  coins: number;
  other: number;
  /** Bills paid from memberships: no money changed hands at the time. */
  membership: number;
  /** Membership deposits taken, in cash and UPI (already inside `cash` and `upi`). */
  membershipDeposits: number;
  refundsCash: number;
  refundsOther: number;
  expectedCash: number;
};

export function shiftExpected({ openingCash, payments, refunds, pickups, memberships = [] }: ShiftTakings): ShiftExpected {
  const sum = <T extends { amount: number }>(rows: T[], keep: (row: T) => boolean) => rows.filter(keep).reduce((total, row) => total + row.amount, 0);
  const deposits = (mode: "CASH" | "UPI") => sum(memberships, (row) => row.mode === mode && row.amount > 0);
  const paidBack = (mode: "CASH" | "UPI") => -sum(memberships, (row) => row.mode === mode && row.amount < 0);
  const cash = sum(payments, (row) => row.mode === "CASH") + sum(pickups, (row) => row.mode === "CASH") + deposits("CASH");
  const upi = sum(payments, (row) => row.mode === "UPI") + sum(pickups, (row) => row.mode === "UPI") + deposits("UPI");
  const refundsCash = sum(refunds, (row) => row.mode === "CASH") + paidBack("CASH");
  return {
    cash,
    upi,
    coins: sum(payments, (row) => row.mode === "COINS"),
    other: sum(payments, (row) => row.mode === "OTHER"),
    membership: sum(payments, (row) => row.mode === "MEMBERSHIP"),
    membershipDeposits: deposits("CASH") + deposits("UPI"),
    refundsCash,
    refundsOther: sum(refunds, (row) => row.mode !== "CASH") + paidBack("UPI"),
    expectedCash: openingCash + cash - refundsCash,
  };
}

/**
 * Refund for returning `quantity` of a bill line (pieces or grams), in proportion to what the
 * line was charged after discounts. Returning the last units refunds exactly what is left, so
 * the refunds of a line never add up to more than it was charged.
 */
export function returnAmount(line: { quantity: number; lineTotal: number; taxable: number; tax: number }, done: { quantity: number; amount: number; taxable: number; tax: number }, quantity: number) {
  if (quantity <= 0 || done.quantity + quantity > line.quantity) return null;
  if (done.quantity + quantity === line.quantity) {
    return { amount: line.lineTotal - done.amount, taxable: line.taxable - done.taxable, tax: line.tax - done.tax };
  }
  const share = (value: number) => Math.round((value * quantity) / line.quantity);
  return { amount: share(line.lineTotal), taxable: share(line.taxable), tax: share(line.tax) };
}

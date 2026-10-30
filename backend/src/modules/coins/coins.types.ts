import type { CoinTransactionType } from "../../generated/prisma/client.js";

export type CoinChange = {
  userId: string;
  /** Signed: positive credits, negative debits. */
  amount: number;
  type: CoinTransactionType;
  orderId?: string;
  counterSaleId?: string;
  note?: string;
};

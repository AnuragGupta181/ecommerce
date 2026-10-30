import type { StockMovementType } from "../../generated/prisma/client.js";

export type ListingStockChange = {
  listingId: string;
  /** Signed: negative removes stock. */
  delta: number;
  type: StockMovementType;
  reason?: string;
  orderId?: string;
  subscriptionDeliveryId?: string;
  counterSaleId?: string;
  actorId?: string;
};

/** Units one change took from or put into a batch, with that batch's cost, price and MRP per unit. */
export type BatchSplit = { batchId: string; quantity: number; costPrice: number | null; unitPrice: number; unitMrp: number };

export type StockChangeResult = {
  listingId: string;
  stockAfter: number;
  lowStockThreshold: number;
  crossedLow: boolean;
  /** Per batch, in the order taken (sales) or put back (returns). */
  batches: BatchSplit[];
};

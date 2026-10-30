import type { StockMovementType } from "../../generated/prisma/client.js";

export type ListingStockChange = {
  listingId: string;
  /** Signed: negative removes stock. */
  delta: number;
  type: StockMovementType;
  reason?: string;
  orderId?: string;
  subscriptionDeliveryId?: string;
  actorId?: string;
};

export type StockChangeResult = { listingId: string; stockAfter: number; lowStockThreshold: number; crossedLow: boolean };

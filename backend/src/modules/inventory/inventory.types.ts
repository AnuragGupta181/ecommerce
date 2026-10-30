import type { StockMovementType } from "../../generated/prisma/client.js";

export type StockChange = {
  variantId: string;
  /** Signed quantity: negative removes stock. */
  delta: number;
  type: StockMovementType;
  reason?: string;
  orderId?: string;
  actorId?: string;
};

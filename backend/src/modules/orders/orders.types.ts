import type { CancelCause, Prisma } from "../../generated/prisma/client.js";
import type { RequestedLine } from "../cart/cart.types.js";

/** Who is performing a status change; recorded in the order history. */
export type Actor = { id: string; role: "CUSTOMER" | "ADMIN" | "VENDOR" | "SYSTEM" };

export type TransitionOptions = {
  actor: Actor;
  note?: string;
  reason?: string;
  /** Pickup hand-over: the code the customer shows at the counter. */
  pickupCode?: string;
  /** Payment collected at the hand-over (for a pickup paid at the shop). */
  payment?: { reference?: string };
  /** Cancels only: who caused it. Defaults to CUSTOMER for the customer, SHOP for everyone else. */
  cancelCause?: CancelCause;
  /** The admin refunds an online order without the customer's return request; the goods may be unfit to sell. */
  adminRefund?: { restock: boolean };
};

export type OrderWithItems = Prisma.OrderGetPayload<{ include: { items: true } }>;

/** Vendor portal calls pass their vendor id; admin calls pass nothing and see every shop. */
export type OrderScope = { vendorId?: string };

export type Checkout = { branchId: string; lines: RequestedLine[]; fromCart: boolean };

import type { Prisma } from "../../generated/prisma/client.js";
import type { RequestedLine } from "../cart/cart.types.js";

/** Who is performing a status change; recorded in the order history. */
export type Actor = { id: string; role: "CUSTOMER" | "ADMIN" | "VENDOR" };

export type TransitionOptions = { actor: Actor; note?: string; reason?: string };

export type OrderWithItems = Prisma.OrderGetPayload<{ include: { items: true } }>;

/** Vendor portal calls pass their vendor id; admin calls pass nothing and see every shop. */
export type OrderScope = { vendorId?: string };

export type Checkout = { branchId: string; lines: RequestedLine[]; fromCart: boolean };

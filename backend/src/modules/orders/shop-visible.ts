import type { Prisma } from "../../generated/prisma/client.js";

/**
 * Orders a shop may see or count. An online order reaches the shop when it is paid, so one still
 * waiting for money, or cancelled without it, does not exist for the shop.
 */
export const SHOP_VISIBLE = {
  status: { not: "AWAITING_PAYMENT" },
  OR: [{ cancelCause: null }, { cancelCause: { not: "UNPAID" } }],
} satisfies Prisma.OrderWhereInput;

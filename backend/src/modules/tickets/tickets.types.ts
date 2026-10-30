/** Whose view of the ticket: the customer who raised it, the shop, or the platform. */
export type TicketSide = { kind: "CUSTOMER"; userId: string } | { kind: "VENDOR"; vendorId: string; userId: string } | { kind: "ADMIN"; userId: string };

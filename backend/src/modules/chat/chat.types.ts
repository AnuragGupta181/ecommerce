/** Who is reading or writing: the customer side or the vendor side of a conversation. */
export type ChatSide = { kind: "CUSTOMER"; userId: string } | { kind: "VENDOR"; vendorId: string; userId: string };

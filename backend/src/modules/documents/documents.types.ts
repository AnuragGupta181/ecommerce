export type DocumentKind = "invoice" | "statement" | "receipt" | "payout" | "bill";

/** Who is asking: limits every document to the people it belongs to. */
export type DocumentScope = { userId?: string; vendorId?: string; admin?: boolean };

export type Address = { name: string; phone: string; line1: string; line2?: string | null; landmark?: string | null; city: string; state: string; pincode: string };

export type DocumentSeries = "INV" | "RCPT" | "SUB" | "TKT" | "PAY" | "BILL";

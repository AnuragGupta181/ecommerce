export type CartRow = { id: string; variantId: string; quantity: number; branchId: string | null };

export type AddItemInput = { variantId: string; quantity: number; branchId?: string; replaceCart?: boolean };

export type RequestedLine = { variantId: string; quantity: number; cartItemId?: string };

export type QuoteOptions = { couponCode?: string; useCoins?: boolean; fulfilment?: "DELIVERY" | "PICKUP" };

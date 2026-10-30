export type ShopState = "OPEN" | "CLOSED";

export type ShopStatus = {
  state: ShopState;
  /** Shown to customers when closed, e.g. "Opens at 06:00" or the vendor's own message. */
  message: string | null;
};

export type ShopHours = {
  isActive: boolean;
  isOnline: boolean;
  offlineMessage: string | null;
  opensAt: string | null;
  closesAt: string | null;
  vendorApproved: boolean;
};

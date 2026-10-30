export type Period = { from: Date; to: Date };

export type SettlementOrder = { itemsTotal: number; deliveryFee: number; payable: number; commissionAmount: number; vendorEarning: number };

export type SettlementDrop = { goodsAmount: number; deliveryFee: number };

/** A counter bill paid partly with coins: the shop never received that money. */
export type SettlementCounterSale = { coinsUsed: number };

export type Settlement = {
  orderCount: number;
  deliveryCount: number;
  /** Sales value: goods + delivery for orders and subscription drops. */
  grossAmount: number;
  commissionAmount: number;
  /** Money the vendor already received from customers. */
  collectedByVendor: number;
  /** What the vendor earns after commission. */
  vendorEarning: number;
  counterSaleCount: number;
  /** Coins customers paid with at the counter, which the platform owes the shop. */
  coinCredit: number;
  /** Platform → vendor when positive, vendor → platform when negative. */
  netAmount: number;
};

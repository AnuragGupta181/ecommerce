import { PAISE_PER_COIN } from "../pricing/pricing.js";
import type { Settlement, SettlementCounterSale, SettlementDrop, SettlementOrder, SettlementReturn } from "./payouts.types.js";

/**
 * Pure settlement maths between the platform and a vendor. Money is paise.
 *
 * Customers pay the vendor's rider (cash/UPI on delivery), so the vendor already holds what the
 * customer paid. The platform funded coupons and coins, and is owed its commission:
 *   owedToVendor = vendorEarning − collectedByVendor
 * Positive: the platform pays the vendor. Negative: the vendor pays the platform.
 *
 * Returned goods were refunded by the shop, so they only change the commission and the coupon and coins
 * owed; that amount is worked out when the return is settled and added to the next payout.
 *
 * Counter bills carry no commission; only coins customers paid with there are owed to the shop.
 */

export function commissionOn(goods: number, commissionBps: number): number {
  return Math.round((goods * commissionBps) / 10_000);
}

export function settle(orders: SettlementOrder[], drops: SettlementDrop[], commissionBps: number, counterSales: SettlementCounterSale[] = [], returns: SettlementReturn[] = []): Settlement {
  const orderGross = orders.reduce((sum, order) => sum + order.itemsTotal + order.deliveryFee, 0);
  const orderCommission = orders.reduce((sum, order) => sum + order.commissionAmount, 0);
  const orderEarning = orders.reduce((sum, order) => sum + order.vendorEarning, 0);
  const orderCollected = orders.reduce((sum, order) => sum + order.payable, 0);

  // Subscription customers pay the shop directly for exactly what was delivered.
  const dropGoods = drops.reduce((sum, drop) => sum + drop.goodsAmount, 0);
  const dropGross = drops.reduce((sum, drop) => sum + drop.goodsAmount + drop.deliveryFee, 0);
  const dropCommission = commissionOn(dropGoods, commissionBps);

  const coinCredit = counterSales.reduce((sum, sale) => sum + sale.coinsUsed * PAISE_PER_COIN, 0);
  const returnAdjustment = returns.reduce((sum, row) => sum + row.payoutAdjustment, 0);
  const commissionAmount = orderCommission + dropCommission;
  const vendorEarning = orderEarning + dropGross - dropCommission;
  const collectedByVendor = orderCollected + dropGross;
  return {
    orderCount: orders.length,
    deliveryCount: drops.length,
    grossAmount: orderGross + dropGross,
    commissionAmount,
    collectedByVendor,
    vendorEarning,
    counterSaleCount: counterSales.length,
    coinCredit,
    returnCount: returns.length,
    returnAdjustment,
    netAmount: vendorEarning - collectedByVendor + coinCredit + returnAdjustment,
  };
}

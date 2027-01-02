import { PAISE_PER_COIN } from "../pricing/pricing.js";
import type { Settlement, SettlementCounterSale, SettlementDrop, SettlementOrder } from "./payouts.types.js";

/**
 * Pure settlement maths between the platform and a vendor. Money is paise.
 *
 * Customers pay the vendor's rider (cash/UPI on delivery), so the vendor already holds what the
 * customer paid. The platform funded coupons and coins, and is owed its commission:
 *   owedToVendor = vendorEarning − collectedByVendor
 * An online order is the other way round: the company holds the money. It also bears Razorpay's fee,
 * except on returns and the shop's own cancels, which arrive here as charges (ADR 0013).
 * Positive: the platform pays the vendor. Negative: the vendor pays the platform.
 *
 * Counter bills carry no commission; only coins customers paid with there are owed to the shop.
 */

export function commissionOn(goods: number, commissionBps: number): number {
  return Math.round((goods * commissionBps) / 10_000);
}

export function settle(orders: SettlementOrder[], drops: SettlementDrop[], commissionBps: number, counterSales: SettlementCounterSale[] = [], charges: { amount: number }[] = []): Settlement {
  const orderGross = orders.reduce((sum, order) => sum + order.itemsTotal + order.deliveryFee, 0);
  const orderCommission = orders.reduce((sum, order) => sum + order.commissionAmount, 0);
  const orderEarning = orders.reduce((sum, order) => sum + order.vendorEarning, 0);
  const orderCollected = orders.reduce((sum, order) => sum + (order.online ? order.online.membershipUsed : order.payable), 0);
  const chargesAmount = charges.reduce((sum, charge) => sum + charge.amount, 0);

  // Subscription customers pay the shop directly for exactly what was delivered.
  const dropGoods = drops.reduce((sum, drop) => sum + drop.goodsAmount, 0);
  const dropGross = drops.reduce((sum, drop) => sum + drop.goodsAmount + drop.deliveryFee, 0);
  const dropCommission = commissionOn(dropGoods, commissionBps);

  const coinCredit = counterSales.reduce((sum, sale) => sum + sale.coinsUsed * PAISE_PER_COIN, 0);
  const commissionAmount = orderCommission + dropCommission;
  const vendorEarning = orderEarning + dropGross - dropCommission;
  const collectedByVendor = orderCollected + dropGross;
  return {
    orderCount: orders.length,
    deliveryCount: drops.length,
    grossAmount: orderGross + dropGross,
    commissionAmount,
    chargesAmount,
    collectedByVendor,
    vendorEarning,
    counterSaleCount: counterSales.length,
    coinCredit,
    netAmount: vendorEarning - collectedByVendor + coinCredit - chargesAmount,
  };
}

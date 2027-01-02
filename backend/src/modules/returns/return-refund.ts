import { PAISE_PER_COIN } from "../pricing/pricing.js";

/** Pure refund maths for a part of an online order (ADR 0016). Money is paise. */

export type OrderMoney = {
  itemsTotal: number;
  couponDiscount: number;
  coinsUsed: number;
  deliveryFee: number;
  payable: number;
  membershipUsed: number;
  coinsEarned: number;
  commissionAmount: number;
};

/** Everything given back once goods worth `goods` have been refunded in all. */
function givenBack(order: OrderMoney, goods: number) {
  const all = goods >= order.itemsTotal;
  const share = (amount: number) => (all || order.itemsTotal === 0 ? amount : Math.floor((amount * goods) / order.itemsTotal));
  const goodsMoney = share(order.itemsTotal - order.couponDiscount - order.coinsUsed * PAISE_PER_COIN);
  const deliveryFee = all ? order.deliveryFee : 0;
  const value = goodsMoney + deliveryFee;
  const membership = all ? order.membershipUsed : order.payable > 0 ? Math.floor((order.membershipUsed * value) / order.payable) : 0;
  return { goodsMoney, deliveryFee, membership, money: value - membership, coins: share(order.coinsUsed), earned: share(order.coinsEarned), commission: share(order.commissionAmount) };
}

/**
 * What refunding goods worth `goods` (shop price) gives back, after `done` was refunded before.
 * Taking the difference of two running totals makes the parts add up to exactly what was paid.
 */
export function refundFor(order: OrderMoney, done: number, goods: number) {
  const before = givenBack(order, done);
  const after = givenBack(order, done + goods);
  const goodsMoney = after.goodsMoney - before.goodsMoney;
  const commissionBack = after.commission - before.commission;
  return {
    goodsAmount: goods,
    deliveryFee: after.deliveryFee - before.deliveryFee,
    /** Cash or UPI from the shop. */
    refundAmount: after.money - before.money,
    /** Running totals too, to split them into deposit and bonus without rounding twice. */
    membershipBefore: before.membership,
    membershipAfter: after.membership,
    membershipBack: after.membership - before.membership,
    coinsBack: after.coins - before.coins,
    /** Coins earned on these goods, to take back. */
    coinsToReverse: after.earned - before.earned,
    commissionBack,
    /**
     * The company drops its commission, but no longer pays for the coupon and coins on these goods:
     * the shop refunded only what the customer really paid. The delivery fee cancels out.
     */
    payoutAdjustment: commissionBack - (goods - goodsMoney),
  };
}

export type Refund = ReturnType<typeof refundFor>;

/** The GST inside `quantity` of an order line, exact once all of it is back. */
export function lineShare(line: { quantity: number; taxable: number | null; tax: number | null }, before: number, quantity: number) {
  const upTo = (amount: number | null, units: number) => (units >= line.quantity ? (amount ?? 0) : Math.floor(((amount ?? 0) * units) / line.quantity));
  return { taxable: upTo(line.taxable, before + quantity) - upTo(line.taxable, before), tax: upTo(line.tax, before + quantity) - upTo(line.tax, before) };
}

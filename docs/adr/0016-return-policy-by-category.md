# 0016. Return policy by category, with replacement

- Status: Accepted (planned, not built)
- Date: 2027-01-01
- Deciders: repository owner

## Context

Online orders have one rule for the whole store: `Settings.returnWindowDays` (default 7, 0 turns returns off).
Milk and a shirt therefore get the same 7 days. A customer can only return the whole order, cannot ask for a
replacement, and sees no policy before buying. Counter sales already have their own returns with exchange
(ADR 0005) and are not part of this decision.

## Decision

Every product has one of three policies and a time limit:

| Policy | What the customer can ask for |
|---|---|
| `NONE` | Nothing. Shown as "No returns" |
| `REPLACE` | The same item again, no money back |
| `REFUND` | Money back, or a replacement |

1. **Where it is set.** On the category. A product may override it. The first one found wins: product,
   sub-category, parent category, then the store default (`REFUND` for `Settings.returnWindowDays`).
2. **The time limit is in hours**, counted from delivery, so "24 hours" and "7 days" both fit.
   Policy and limit are always set together.
3. **The order keeps the policy it was sold with.** Each order item stores a copy, so a later change never
   alters an old order. Items sold before this change use the store default.
4. **The customer picks items and quantities.** One basket can hold milk and a shirt, so a whole-order return
   cannot follow two policies.
5. **The server decides** what can be returned. Clients only show it.
6. **Replacement:** the shop hands over fresh units, which leave its stock. The units that come back are not put
   on sale again. Prices, coins and payout do not change. With no stock left, the shop can refund instead.
7. **Refund of some items:** the customer gets back those items' share of what they paid after coupon and coins.
   Coins used, coins earned and membership money follow the same share. The delivery fee comes back only when
   the whole order is returned. The last return takes the exact remainder, so rounding never loses a paisa.
8. **Order status:** the order becomes `RETURNED` only when every unit was refunded. After a replacement or a part
   refund it goes back to `DELIVERED`, without repeating the delivery effects (coins, referral reward).
9. **Only the admin sets policies** in the first version. Shops see them but cannot change them.
10. **Returns and replacements happen at the shop counter.** GroLo works locally, so the customer brings the item to
    the shop that sold it. No rider collects it or brings the replacement.

### How it works

1. The customer opens the order, picks the items, chooses replacement or refund, and adds a reason. A damaged,
   spoiled or wrong item needs a photo. The request must be sent within the time limit.
2. The app says what to do next: bring the item and the order number to the shop, with its address and directions.
3. At the counter, staff open the online order in the POS, check the item, and accept or reject the request.
   A customer who walks in within the limit without a request is served the same way; staff see the item, so no
   photo is needed.
4. Staff hand over the replacement, or pay the refund. The customer gets a confirmation.

### Payment decision

| Question | Decision |
|---|---|
| Delivery cost of a return or replacement | None, because there is no trip. The customer comes to the shop |
| Who pays the refund | The shop that sold the item, because it holds the customer's money (cash, or UPI to the shop) |
| How it is paid | Cash or UPI at the counter. Staff record which one, and the UPI reference |
| How much | The items' share of what the customer paid after coupon and coins (rule 7) |
| Coins and membership money | Go back to the customer's account by themselves, never as cash |
| Original delivery fee | Returned only when the whole order is refunded |
| Who approves | A replacement: any counter staff. Money back: needs the owner PIN, as for counter bills (ADR 0005) |
| Cash in the drawer | A cash refund counts in the shift, so the closing cash still matches |
| Shop's payout | The shop's earning and the commission shrink by the same share. If that order was already settled, the difference goes into the next payout |
| Orders paid online later (Razorpay) | Follow ADR 0013: the refund goes back through Razorpay, not as cash |

### Starting policies (confirmed by the owner, 2027-01-01)

| Goods | Policy | Limit |
|---|---|---|
| Milk, vegetables, fruit, bakery and other fresh food | `REPLACE`, if spoiled or wrong | 24 hours |
| Packed grocery | `REPLACE`, if damaged, expired or wrong | 48 hours |
| Medicine | `REPLACE`, if damaged, expired or wrong | 48 hours |
| Personal care, innerwear | `REPLACE`, if damaged or wrong | 48 hours |
| Clothes, footwear | `REFUND` | 7 days |
| Electronics, appliances | `REPLACE`, if faulty | 7 days |
| Everything else | `REFUND` | 7 days |

"No returns" should not stop a customer whose item arrived damaged, expired or wrong: consumer rules may
require a remedy. That is why the table uses a short `REPLACE` and not `NONE`.

## Open points

| Question | Who answers |
|---|---|
| How long after the request may the customer come to the shop? (Suggested: 3 days) | Owner |
| Legal wording, what must be offered for faulty goods and medicine, and whether "bring it to the shop" is enough for delivered orders | Lawyer or CA |

## Consequences

- Good: fresh food no longer carries a 7-day return, and the customer knows the rule before paying.
- Good: one basket can mix goods with different rules.
- Good: no return trips to plan or pay for, and staff check the item before any money or stock moves.
- Bad or risky: a customer who cannot travel to the shop has no return. Support handles those by hand.
- Bad or risky: a part refund touches coins, membership, commission, payouts, GST reports and dashboards.
- Bad or risky: today an order returned after its payout was created is not taken back from the shop. Part refunds
  make this more common, so it must be solved in the same work.
- Follow-up tasks: see "Return policy by category" in [PLAN.md](../PLAN.md).

## Alternatives considered

- Only a per-product setting: too much work for the admin, and easy to forget on a new product.
- Keep whole-order returns: a basket with milk would block the return of a shirt.
- A new `REPLACED` order status: every client, report and payout query would need it, and the order is still a
  completed sale.

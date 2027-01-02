# 0016. Return policy by category, settled at the shop counter

- Status: Accepted (planned, not built)
- Date: 2027-01-01, rules made final by the owner on 2027-01-02
- Deciders: repository owner

> **This is the final version.** It replaces the first version of 2027-01-01 (only the admin sets policies, refunds of online orders through
> Razorpay) and the three return switches built on the branch `feat/razorpay-payments`. Where code says otherwise, the code is wrong:
> see "Code to correct" in [RAZORPAY.md](../RAZORPAY.md).

## Context

Online orders have one rule for the whole store: `Settings.returnWindowDays` (default 7, 0 turns returns off). Milk and a shirt get the
same 7 days. A customer can only return the whole order, cannot ask for a replacement, and sees no policy before buying. Counter sales
already have their own returns with exchange (ADR 0005) and are not part of this decision.

GroLo serves nearby villages. Customers live close to the shop, so they can bring goods back themselves.

## Decision

### Who sets the rules

1. **The admin sets a policy for each category.** A product may override it.
2. **A shop may set its own policy for a category, and the shop's policy wins** over the admin's for that shop's goods.
3. **The admin keeps full control.** The admin sees every shop's policy, and can change or remove it.
4. The first one found wins: the shop's policy (sub-category, then parent), the admin's product, sub-category, parent, then the store default.
5. **Nobody can switch off returns of damaged, expired or wrong goods**, neither a shop nor the admin. A shop cannot shorten their time limit.
6. **The order keeps the policy it was sold with.** Each order item stores a copy, so a change applies to new orders only.

| Policy | Customer changed their mind | Damaged, expired or wrong item |
|---|---|---|
| `NONE` | Nothing | New item or cash, the customer chooses |
| `REPLACE` | Exchange only | New item or cash, the customer chooses |
| `REFUND` | Cash or exchange | New item or cash, the customer chooses |

With no stock left for a replacement, the shop pays cash.

### Time limits

- **Food and drink: ask within 24 hours of delivery. Everything else: within 2 days.** Stored in hours. The admin or a shop may set a longer limit for a category.
- After asking, the customer has **2 days to come to the shop**. Then the request closes by itself.

| Goods | Starting policy | Limit |
|---|---|---|
| Milk, vegetables, fruit, bakery, packed food and drinks | `NONE` | 24 hours |
| Medicine, personal care, innerwear | `NONE` | 2 days |
| Electronics, appliances | `NONE` | 2 days |
| Clothes, footwear | `REFUND` | 2 days |
| Everything else (store default) | `REFUND` | 2 days |

`NONE` is shown to customers as "Return only if damaged, expired or wrong", never as "No returns".

### How a return works

1. The customer opens the order, picks **items and quantities**, and gives a reason. A damaged or wrong item needs a photo.
2. The app answers: "Money is not sent online. Bring the item to the shop within 2 days", with the address, directions and a **return code**.
3. **Everything happens at the shop's counter.** No rider collects goods and nothing is returned online.
4. Staff open the return in the shop portal with the code, check the item, and accept or reject it. A rejection needs a reason.
5. Staff hand over a new item, or pay cash. The server works out the amount; staff never type it.
6. Staff press "Cash paid" and the **owner's PIN** confirms it. The customer sees it in the app, the admin sees who paid, how much and when.
   Those units can never be refunded again.
7. The admin can overturn a wrong rejection.

### "It is expired"

Each order line records the stock batches it was filled from (`OrderItemBatch`), and a batch may carry an expiry date.

| Expiry date of the batch sold | What happens |
|---|---|
| Recorded, and not passed on the day of delivery | **Rejected automatically.** The customer sees the recorded date |
| Recorded, and passed by the day of delivery | The request goes ahead |
| Not recorded | The customer sends a photo or shows the item at the shop; the shop decides |

**One way out of the automatic rejection:** "The packet shows another date", with a photo of the printed date. The shop then checks it. Staff can
type a wrong date or pack from another batch, and an honest customer must not be shut out.

### Money

| Question | Decision |
|---|---|
| How much | Only the returned items' share of what the customer paid after coupon and coins. The last return takes the exact remainder |
| How it is paid | Cash at the counter, **also when the order was paid online** |
| Coins and membership money | Go back to the customer's account by themselves, in the same share, never as cash |
| Delivery fee | Returned only when the whole order is returned |
| Commission | None on returned items |
| Order paid by cash or UPI to the shop | The shop already holds the money and pays from it |
| Order paid online | The company holds the money, so the shop's **next payout gives the cash back**. Razorpay's fee on the returned share is the shop's |
| Cash drawer | A cash refund counts in the shift, so the closing cash still matches |

Examples, an online order of Rs 1,000, commission 10%, Razorpay fee Rs 23.60:

| Returned | Cash paid by the shop | Payout to the shop |
|---|---|---|
| Nothing | Rs 0 | Rs 900.00 |
| Goods of Rs 200 | Rs 200 | Rs 720 + Rs 200 - Rs 4.72 = **Rs 915.28** |
| Everything | Rs 1,000 | Rs 1,000 - Rs 23.60 = **Rs 976.40** |

**Razorpay sends money back in four cases only:** the order is cancelled before delivery, it was paid twice, it was paid too late, or the
admin overturns a shop's wrong refusal. In the last case only the returned items are refunded and the shop's next payout pays for it.

### Order status and stock

- The order becomes `RETURNED` only when every unit was refunded. After a replacement or a part refund it is `DELIVERED` again, without repeating the delivery effects (coins, referral reward).
- A replacement takes fresh units from stock. Prices, coins and payout do not change. Returned units do not go back on sale by themselves.

## Chosen while writing this down

The owner has not confirmed these one by one and can change them: packed food counts as food (24 hours); Razorpay's fee is shared by value on a part return; the
shop's policy is set per category, not per product; the customer's choice of new item or cash holds for every kind of damaged goods.

## Open points

| Question | Who answers |
|---|---|
| **May an online payment be refunded in cash?** Razorpay or the card networks may require the original way. Not checked. Ask before going live | Razorpay |
| Legal wording for faulty goods and medicine, and whether 24 hours and "bring it to the shop" are enough | Lawyer or CA |
| A cash order whose shop wrongly refuses: there is no Razorpay payment to send back. Who pays the customer, and how? | Owner |

## Consequences

- Good: no return trips, staff check goods before money moves, and the rule is shown before paying.
- Good: fresh food no longer carries a 7-day return, and one basket can mix goods with different rules.
- Bad or risky: a customer who cannot travel has no return. Support handles those by hand.
- Bad or risky: 2 days is short for electronics that fail later. Set a longer limit for that category if customers complain.
- Bad or risky: a part refund touches coins, membership, commission, payouts, GST reports and dashboards.
- Follow-up tasks: "Return policy by category" in [PLAN.md](../PLAN.md).

## Alternatives considered

- Only the admin sets policies (first version): shops know their goods, so the owner gave them the last word.
- Refund online orders through Razorpay: takes 5 to 7 working days while the customer is standing at the counter.
- Whole-order returns: a basket with milk would block the return of a shirt.
- A new `REPLACED` order status: every client, report and payout query would need it, and the order is still a completed sale.

# 0016. Return policy by category, settled at the shop counter

- Status: Accepted. Built 2027-01-02 for orders paid by cash or UPI to the shop; refunds through Razorpay come with the Razorpay work
- Date: 2027-01-01, rules made final by the owner on 2027-01-02 (cash or online refund, and final rejections, added the same day)
- Deciders: repository owner

> **This is the final version.** It replaces the first version of 2027-01-01 (only the admin sets policies, refunds of online orders through
> Razorpay) and the three return switches built on the branch `feat/razorpay-payments`. Where code says otherwise, the code is wrong:
> see "Code to correct" in [RAZORPAY.md](../RAZORPAY.md).

## Context

Before this decision, online orders had one rule for the whole store: `Settings.returnWindowDays` (default 7, 0 turned returns off). Milk and a shirt got the
same 7 days. A customer could only return the whole order, could not ask for a replacement, and saw no policy before buying. Counter sales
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
| `NONE` | Nothing | New item or money back, the customer chooses |
| `REPLACE` | Exchange only | New item or money back, the customer chooses |
| `REFUND` | Money back or exchange | New item or money back, the customer chooses |

With no stock left for a replacement, the customer gets the money back. Whether it is paid **in cash or online** is chosen at the counter, see below.

### Time limits

- **Food and drink: ask within 24 hours of delivery. Everything else: within 2 days.** Stored in hours. The admin or a shop may set a longer limit for a category.
- After asking, the customer has **2 days to come to the shop**. Then the request closes by itself.

| Goods | Starting policy | Limit |
|---|---|---|
| Grocery & Fresh: vegetables, fruit, dairy, bakery, atta, rice, dal, oil, masala, snacks, drinks | `NONE` | 24 hours |
| Daily Essentials (inside Grocery & Fresh, so it needs its own setting) | `NONE` | 2 days |
| Innerwear, socks, thermals, kids innerwear | `NONE` | 2 days |
| Nightwear & Loungewear (inside Innerwear & Nightwear, so it needs its own setting) | `REFUND` | 2 days |
| Winter Wear: sweaters, caps, mufflers, gloves | `REFUND` | 2 days |
| Later, when sold: medicine, personal care, electronics, appliances | `NONE` | 2 days |
| Later, when sold: other clothes, footwear | `REFUND` | 2 days |
| Everything else (store default) | `REFUND` | 2 days |

`NONE` is shown to customers as "Return only if damaged, expired or wrong", never as "No returns".

### How a return works

1. The customer opens the order, picks **items and quantities**, and gives a reason. A damaged or wrong item needs a photo.
2. The app answers: "Bring the item to the shop within 2 days. The shop checks it first", with the address, directions and a **return code**.
3. **Everything happens at the shop's counter.** No rider collects goods, and no money moves before the item was checked.
4. Staff open the return in the shop portal with the code, check the item, and accept or reject it. A rejection needs a reason.
5. After accepting, staff hand over a new item or pay the money back, and choose **one of two ways**: **Cash** or **Online**. The server works out the amount; staff never type it.
   The shop normally chooses. The company's admin can also open a waiting return in the admin portal, and accept it and choose the way, or reject it.
6. The shop **owner's PIN** confirms a refund made by the shop; an admin's own login is enough. Both are recorded. The customer sees it in the app, the admin sees who paid, how much, which way and when.
   Those units can never be refunded again.
7. **A rejection is final.** The return is cancelled, the order stays delivered and nobody pays anything: not the shop, not the company. The customer sees the reason.
   The same item cannot be requested again, and the app offers no appeal or complaint button for it (owner, 2027-01-02: strict rules).

### Distance

- A return has **no distance limit of its own**, and the customer comes to the shop, so nobody pays for a trip. The app shows how far the shop is.
- The limit that exists is for delivery: each branch sets "Delivers up to (km)", 5 km unless the shop changes it (the owner kept 5 km on 2027-01-02). Pickup orders have no limit.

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
| How it is paid | **Cash or online, chosen at the counter for each return**, whichever way the order was paid |
| Online, order paid online | Razorpay sends it back to the account or card that paid, in 5 to 7 working days |
| Online, order paid by cash or UPI to the shop | There is no Razorpay payment to send back. The shop pays from its own UPI app and staff enter the reference number. No Razorpay fee |
| Coins and membership money | Go back to the customer's account by themselves, in the same share, never as cash |
| Delivery fee | Returned only when the whole order is returned |
| Commission | None on returned items |
| Order paid by cash or UPI to the shop | The shop already holds the money and pays from it |
| Order paid online, refunded in cash | The company holds the money, so the shop's **next payout gives the cash back**. Razorpay's fee on the returned share is the shop's |
| Order paid online, refunded online | The company's Razorpay balance pays. The shop's next payout leaves the returned items out, less Razorpay's fee on them |
| Cash drawer | A cash refund counts in the shift, so the closing cash still matches |

Examples, an online order of Rs 1,000, commission 10%, Razorpay fee Rs 23.60:

| Returned | Payout after a cash refund | Payout after an online refund |
|---|---|---|
| Nothing | Rs 900.00 | Rs 900.00 |
| Goods of Rs 200 | Rs 720 + Rs 200 - Rs 4.72 = **Rs 915.28** | Rs 720 - Rs 4.72 = **Rs 715.28** |
| Everything | Rs 1,000 - Rs 23.60 = **Rs 976.40** | **Rs -23.60**, taken from the next payout |

The shop ends with the same money either way: in the cash column it already paid Rs 200 or Rs 1,000 from its drawer. Razorpay keeps its
fee on the original payment in both cases and adds none for a normal refund, so refunding in cash does not save the fee.

**Razorpay sends money back in four cases only:** the order is cancelled before delivery, it was paid twice, it was paid too late, or the
counter accepted a return and chose "Online" for an order paid online. In the last case only the returned items are refunded.

### Order status and stock

- The order becomes `RETURNED` only when every unit was refunded. After a replacement or a part refund it is `DELIVERED` again, without repeating the delivery effects (coins, referral reward).
- A replacement takes fresh units from stock. Prices, coins and payout do not change. Returned units do not go back on sale by themselves.

## How it was built

Code: `backend/src/modules/returns/`. `return-policy.ts` (rules, time limits) and `return-refund.ts` (money) are pure and unit tested.

- **One waiting return per order.** The order is `RETURN_REQUESTED` meanwhile. The customer can cancel it and ask again in time.
- **Only a refusal at the counter uses up the units for good.** A cancelled or lapsed request does not, and neither does the automatic "our record says it had not expired" answer: nothing is saved then, and the customer may add a photo.
- **The counter may take fewer units than asked for.** The rest stays with the customer, who can ask again in time.
- **Customers who did not ask first** are served from the order number or phone. The same time limit applies; staff see the goods, so no photo is needed.
- A category without its own rule uses its parent's. Policy and hours are looked up separately, so a category can change only one of them.
- Orders from before this change have no copied rule and use the store default.
- `Settings.returnWindowDays` is no longer used. The column stays so that the previous API version keeps running during a deploy.
- Photos are made smaller in the browser and the app, because Vercel refuses requests above 4.5 MB.

## Chosen while writing this down

The owner has not confirmed these one by one and can change them: packed food counts as food (24 hours); Razorpay's fee is shared by value on a part return; the
shop's policy is set per category, not per product; the customer's choice of new item or cash holds for every kind of damaged goods.

## Open points

| Question | Who answers |
|---|---|
| **May an online payment be refunded in cash?** [Razorpay's terms](https://razorpay.com/terms/) (read 2027-01-02) send every refund started there to the original payment method, and forbid processing transactions "in order to give customers cash". They do not name a cash refund at a shop. The owner keeps both ways; get a written answer before going live, above all for credit cards | Razorpay |
| Legal wording for faulty goods and medicine, and whether 24 hours and "bring it to the shop" are enough | Lawyer or CA |
| A final rejection when the goods really were faulty: consumer rules for e-commerce are reported to forbid sellers from refusing faulty goods. The owner knows this and accepts the risk for now | Lawyer or CA, later |

## Consequences

- Good: no return trips, staff check goods before money moves, and the rule is shown before paying.
- Good: fresh food no longer carries a 7-day return, and one basket can mix goods with different rules.
- Bad or risky: a customer who cannot travel has no return. Support handles those by hand.
- Bad or risky: 2 days is short for electronics that fail later. Set a longer limit for that category if customers complain.
- Bad or risky: a part refund touches coins, membership, commission, payouts, GST reports and dashboards.
- Follow-up tasks: "Return policy by category" in [PLAN.md](../PLAN.md).

## Alternatives considered

- Only the admin sets policies (first version): shops know their goods, so the owner gave them the last word.
- Refund online orders only through Razorpay: the owner wants the choice at the counter, and it takes 5 to 7 working days while the customer is standing at the counter.
- The admin overturns a shop's rejection (earlier on 2027-01-02): the owner made the shop's check final.
- Whole-order returns: a basket with milk would block the return of a shirt.
- A new `REPLACED` order status: every client, report and payout query would need it, and the order is still a completed sale.

# 0013. Online payments with Razorpay: straight to shops, or through the company

- Status: Accepted (direction only; the open points below are decided before or while building)
- Date: 2026-12-31
- Deciders: repository owner

## Update, 2027-01-01 (owner)

This replaces the parts of the decision below that differ. Details, research and remaining work: [RAZORPAY.md](../RAZORPAY.md).

- **Route is not built now.** Razorpay asks for more than Rs 40 lakh domestic turnover. The company collects every online payment and pays shops by payout.
- **Fee:** the company bears it on delivered orders and when the customer cancels before delivery; the shop bears it on returned goods and its own cancels.
- **Hold:** online money enters a payout 7 days after delivery.
- **Returns** (changed 2027-01-02, [ADR 0016](0016-return-policy-by-category.md)): only at the shop's counter, for the returned items only, refunded in cash or online as chosen there. The shop's next payout gives
  cash back. Razorpay refunds only a cancel before delivery, a double or late payment, and an accepted return refunded online. A shop's refusal is final.
- **The code on `feat/razorpay-payments` is older than these rules** and must be corrected first: "Code to correct" in [RAZORPAY.md](../RAZORPAY.md).
- **First version:** orders, then memberships and subscriptions.
- **Still open, and blocking going live:** may the company hold shops' money until the payout (Razorpay and the CA), and may an online payment be refunded in cash (Razorpay)?

## Context

No payment gateway exists. Customers pay by cash or UPI on delivery, at the shop, or to the shop's own UPI, so
the shop always holds the customer's money and `modules/payouts/settlement.ts` works out what each side owes.
The owner wants customers to pay online, with the money reaching the shop directly, and without making shop
owners open Razorpay themselves. The admin must also be able to run without that automatic split.

Razorpay Route splits a payment between the company and "linked accounts", one per shop. The company adds a
shop with its PAN and bank details; Razorpay checks them. A shop's share settles in about 2 working days.

## Decision

Use **Razorpay**, and support **both ways of paying shops** in one design:

| Case | Where the money goes |
|---|---|
| Route on, shop verified | Razorpay sends the shop its earning. The company keeps the commission |
| Route on, shop not verified yet | To the company. The shop's earning is added to its settlement |
| Route off (admin switch) | To the company, for every shop. Settlements are paid by hand, as now |

Rules that hold in every case:

1. **The order remembers its way.** How an order pays its shop is fixed when the payment is created. The admin
   switch changes new orders only.
2. **Never paid twice.** One formula covers all three cases: `owed to shop = vendorEarning - already received by
   the shop`. For cash and shop UPI the shop received the payable (today's behaviour), for Route it received the
   transferred amount, and for company-collected money it received nothing.
3. **Only Razorpay's word counts.** An order becomes paid from a verified webhook or a server-side check, never
   from what the browser or app says. Webhooks are verified by signature and are safe to receive twice.
4. **Amounts come from the server** (`modules/pricing/pricing.ts`), in paise.
5. **Refunds** of a Route order take the shop's share back. What cannot be taken back goes to its next settlement.
6. **Bank details:** only the shop owner changes them, after an emailed code. The portal shows the last 4 digits.
   The number is passed to Razorpay and never logged.
7. **Cash and UPI to the shop stay** as they are.
8. **Bot check.** Starting a payment in the web store needs a solved Turnstile check, like placing an order. The webhook does not: Razorpay's signature proves it.

The shop owner fills in PAN, business name, account number, IFSC and account holder's name in the shop portal,
and sees Checking, Verified or Needs a fix.

Build in Razorpay test mode first. Keys live only in Vercel and local `.env` files, never in the repository.

## Open points

| Question | Who answers |
|---|---|
| May the company hold shops' money (Route off, or shop not verified)? If not, those shops offer only cash and UPI to the shop | Razorpay and the CA |
| Which Route fee applies (their page lists 0.25% and 0.1%, plus GST), and which documents small shops need | Razorpay |
| Who bears the gateway fee (2% plus GST) and the Route fee: the company or the shop | Owner |
| GST and TCS on sales made through the marketplace | CA |
| Is online payment offered for subscriptions, memberships and pickup from the first version? | Owner |
| Is Route on or off at launch? | Owner |

## Consequences

- Good: shops are paid without manual work, a new shop can sell online before Razorpay has checked it, and the
  existing settlements keep working.
- Bad or risky: two money paths to test, and refunds after a shop was paid are the hardest case. Commission on
  cash orders is still collected through settlements. Route needs full company KYC and Razorpay must enable it.
- Follow-up tasks: step 4 in [PLAN.md](../PLAN.md). The emails `payment_received`, `payment_failed` and
  `refund_issued` are written ([EMAILS.md](../EMAILS.md)). Update API.md, DATABASE.md and MARKETPLACE.md with the code.

## Alternatives considered

- Company collects everything: simplest code, but someone pays every shop by hand and the company holds their money.
- Route only: a shop could not sell online until Razorpay has checked it.
- Each shop opens its own Razorpay account: too much work for small shops, and no way to take the commission.

## Sources (checked 2026-12-31)

[Route](https://razorpay.com/route/),
[linked accounts](https://razorpay.com/docs/payments/route/linked-account/?preferred-country=IN),
[transfer fee example](https://razorpay.com/docs/payments/route/transfer-fees-example),
[test keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys)

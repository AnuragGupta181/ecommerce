# Online payments with Razorpay: research, decisions and remaining work

Start here in a new chat. Decision record: [ADR 0013](adr/0013-online-payments-razorpay.md). Endpoints: [API.md](API.md). Tables: [DATABASE.md](DATABASE.md).

> **This document is final (owner, 2027-01-02). The code is not.** The backend on the branch `feat/razorpay-payments` was written before the
> return rules changed, so parts of it are wrong. Recheck it against this page and correct it: see [Code to correct](#code-to-correct).
> **This work comes last:** the return policy is built first (owner, 2027-01-02). Do not merge the branch before that. Return rules: [ADR 0016](adr/0016-return-policy-by-category.md).

**State on 2027-01-02:** this page is on `main`; the code is only on the branch, **not merged or deployed**. It was tested with a stand-in
gateway, **not yet against Razorpay**. No migration has run on Neon. `API.md` and `DATABASE.md` describe the new endpoints and tables only on the branch.

To continue on any computer: `git fetch`, `git switch feat/razorpay-payments`, then merge `main` into it first. The branch started before the GST
and map work, which changed some of the same files (orders, vendors, schema, API.md, PLAN.md). Run `pnpm db:generate`, and test on a new
`?schema=` name: a test schema made before the migration was finished lacks columns. Checked on 2027-01-02: 259 unit and 212 integration
tests pass; the double-submitted checkout test failed once (409 instead of 201) on a busy laptop and then passed three times alone.

## Decisions (owner, 2027-01-01, returns changed 2027-01-02)

| Topic | Decision |
|---|---|
| Who gets the money | The company, for every order. It pays shops through payouts, less its commission |
| Razorpay Route (automatic split) | Not now, and no code for it. Added last, if Razorpay approves the company |
| Razorpay's fee on a delivered order | The **company** |
| Fee when a shop cancels, or goods are returned | The **shop**, from its next payout |
| Fee when the customer cancels before delivery | The **company** |
| Hold before a payout | 7 days after delivery (`onlineHoldDays` in settings) |
| Return rules | The admin sets them by category; a shop's own rule wins; the admin can change or remove it ([ADR 0016](adr/0016-return-policy-by-category.md)) |
| Where goods are returned | Only at the shop's counter. No online return |
| Refund of returned goods | **Cash or online, chosen at the counter** after the item is checked, and only for the returned items. After cash, the shop's next payout gives it back; after an online refund, the payout leaves those items out. No commission on them, and Razorpay's fee on them is the shop's |
| Refund through Razorpay | Only for a cancel before delivery, a double payment, a late payment, or an accepted return of an online order for which the counter chose "Online" |
| A shop refuses a return | Final. The return is cancelled and nobody pays |
| Scope | Orders first (delivery and pickup), then memberships, then subscriptions |
| Account | Test mode for now |

Example, order of Rs 1,000, commission 10%, fee Rs 23.60: the shop gets Rs 900, the company keeps Rs 76.40. A commission under about
2.5% would lose money on every online order.

**Chosen while building; the owner was told and can change them:** 15 minutes to pay, then the order is cancelled and the stock freed. Money
that arrives later, or twice, is refunded. The shop sees an order only once it is paid. Online payment is off until the admin turns it on.
An admin's cancel counts as the company's cost. So does the fee when the customer refuses the parcel or never collects a pickup.

## Code to correct

Found on 2027-01-02 by comparing the branch with the decisions above. Paths are in `backend/src` on `feat/razorpay-payments`. This list may not be
complete: **recheck all payment, refund and payout code against this page and ADR 0016 before merging.**

- [ ] **Payouts can skip an order.** `payouts.service.ts` picks orders by delivery date, and the portal suggests "this month". An order delivered on 28 January is
      held until 4 February, and February's payout then leaves it out. Once the hold is over, a payout must include older unsettled orders and charges too
- [ ] **Return switches.** Remove `onlineReturn`, `replaceAtShop` and `refundAtShop` from `Vendor` and `Order`, the migration, the shop profile, listings and order
      answers. ADR 0016's policies replace them. The migration has not run on Neon, so it can still be rewritten
- [ ] **Online return.** `requestReturn` and `canReturn` follow the shop's switch and `returnWindowDays`. They must follow the item's policy, and lead to the counter
- [ ] **Refund on a return.** `RETURNED` always books a Razorpay refund (`bookOrderRefund` in `order-transitions.ts`). It may do so only when the counter chose
      "Online", and never for a cash refund
- [ ] **Returned goods go back on sale.** `RETURNED` restocks every item unless the admin says otherwise. ADR 0016: returned units do not go back on sale by themselves
- [ ] **Whole order only.** `bookOrderRefund` and `refundOnlineOrder` refund everything. They need items and quantities. `OnlineRefund.gatewayPaymentId` is unique, which
      allows one refund per payment
- [ ] **Shop's account after a return.** `chargeShop` and `settlement.ts` must give back the cash the shop paid (only after a cash refund), drop the commission on returned items and charge the fee by share. The worked examples are in ADR 0016
- [ ] **Hold.** Money must also wait for an open return, and for a category with a longer limit than the hold
- [ ] **Tests and docs.** Update the tests that fix the old rules, and `API.md` and `DATABASE.md` on the branch

Checked and matching: the company collects, no Route code, who bears the fee on a delivered or cancelled order, 15 minutes to pay, late and double
payments refunded, the shop sees only paid orders, online payment off by default, live keys refused outside production.

## What Razorpay's documentation says (read 2027-01-01)

- **Route needs turnover.** Above Rs 40 lakh domestic (GST-3B returns) or Rs 5 lakh export, in the current or the previous financial year, plus a
  written statement that the linked shops serve the customer themselves. [Route](https://razorpay.com/docs/payments/route/?preferred-country=IN),
  [FAQ](https://razorpay.com/docs/payments/route/faqs/). The page still names FY25 and FY26, so ask support for today's rule.
  The FAQ lets a first-year business without GST returns send a self-declaration; whether that lifts the limit is unclear.
- **Webhooks:** HMAC-SHA256 of the raw body in `X-Razorpay-Signature`; at least once, in any order; answer within 5 seconds; retried for 24 hours, then the
  webhook is switched off. [Best practices](https://razorpay.com/docs/webhooks/best-practices/)
- **`payment.failed` can be followed by `payment.captured`** for the same order, so a failure never cancels anything.
- **Fee:** the payment's `fee` includes the GST in `tax`. [Payment entity](https://razorpay.com/docs/api/payments/entity/). It is **not returned** on a refund.
  [Refund FAQ](https://razorpay.com/docs/payments/refunds/faqs.md)
- **Refunds:** `X-Refund-Idempotency` header, 10 characters or more; normal speed takes 5 to 7 working days. Minimum payment and refund: Rs 1.
- **Capture** is automatic by default (Dashboard, Account & Settings, Payment capture). Keep it so: an uncaptured payment never places an order.
- **Order receipts** are at most 40 characters and unique; a repeated one is refused.
- **Localhost gets no webhooks**, and ngrok and loca.lt are blocked; Razorpay suggests zrok. [Test webhooks](https://razorpay.com/docs/webhooks/validate-test)
- **React Native:** `react-native-razorpay`, needs a native build. The docs do not mention the New Architecture, so check that first.

For Route, later: create the transfer from the captured payment (the real fee is known then) with `on_hold`, release it on delivery, and use
`reverse_all` or a transfer reversal on a refund.
[Transfers](https://razorpay.com/docs/api/payments/route/create-transfers-payments),
[refund with reversal](https://razorpay.com/docs/api/payments/route/refund-payments-and-reverse-transfer.md)

## How it works

1. `POST /orders` with `paymentMethod: ONLINE` creates the order as `AWAITING_PAYMENT`. Stock, coins and coupon are taken, no invoice number yet.
2. `POST /orders/:id/payment` returns what the checkout window needs. Calling it again reopens the same payment.
3. The webhook, or `POST /orders/:id/payment/confirm` after asking Razorpay's API, places the order (`placePaidOrder`).
4. The sweep (`GET /cron/payments`, the daily job, and after each new online order) asks Razorpay one last time, cancels overdue orders and re-sends refunds.
5. A cancel (and today also a return, which is to change) writes an `OnlineRefund` in the same transaction and sends it after commit.

Code in `backend/src`: `integrations/payments/` (gateway port, Razorpay and in-memory drivers, signatures), `modules/payments/` (payments, refunds, webhook),
`modules/orders/order-transitions.ts` (`placePaidOrder`, `chargeShop`), `modules/orders/shop-visible.ts`, `modules/payouts/`.
Tests: `tests/unit/online-payments.test.ts`, `tests/integration/online-payments.test.ts`.

## Set up test mode

1. Razorpay dashboard, Test Mode, Account & Settings, API keys, Generate. The secret is shown once.
2. In the `backend/.env` the API runs with, set `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` (a long random string of your own). All
   three or none. The API refuses live keys outside production. A worktree has no `.env` of its own.
3. Apply the migration to the development database.
4. Turn on `onlinePaymentEnabled` (`PATCH /admin/settings` until the admin page has the switch).
5. Webhook URL: `<public API address>/api/v1/payments/razorpay/webhook`, same secret, events `payment.captured`, `payment.failed`, `order.paid`,
   `refund.processed`, `refund.failed`. Razorpay's test-mode OTP is `754081`. Without a webhook, `confirm` and the sweep still place paid orders.
6. Pay with UPI `success@razorpay` or `failure@razorpay`, or card 4100 2800 0000 1007 with any CVV, a future expiry and an OTP of 4 to 10 digits.

## Run the checks

From `backend/`, with Docker Postgres running. Use a new schema name, migrate it once, then test. To save time, run the shards side by side, each on its own schema.

```bash
export DATABASE_URL="postgresql://haat:haat@localhost:5432/haat_test?schema=pay1" DIRECT_URL="$DATABASE_URL" TEST_DATABASE_URL="$DATABASE_URL"
npx prisma migrate deploy
npx vitest run tests/integration/online-payments.test.ts
npx vitest run tests/integration --shard=1/3
pnpm typecheck && pnpm lint && pnpm test:unit
```

Schemas named `rzp_*` on this PC hold an older copy of the migration; do not reuse them. Before committing, leave out the scratch files in
`backend/`: `.p.mjs`, `.p2.mjs` to `.p6.mjs`, `.old.prisma` and `.diff.err`.

## Remaining work

- [x] **Step 1, backend for orders:** first version of the code, with automated tests
- [ ] **Step 1, correct the code:** the list in [Code to correct](#code-to-correct), then recheck everything
- [ ] Step 1, real test: one payment, one failure, one cancel with refund and one late payment in Razorpay test mode
- [ ] Merge `main` into the branch (GST, search and maps are there). Conflicts: `orders.service.ts` and `schema.prisma`; for docs take `main`'s text on returns. GST details must
      also be right on an order that is placed only after payment
- [ ] **Step 2, web store:** "Pay online" at checkout, retry and countdown on the order page, refund status, return rules on product, checkout and order pages. Add both
      payment endpoints to `web/lib/server/forward-rules.ts` and the first to `needsBotCheck()` ([RATE_LIMITING.md](RATE_LIMITING.md) §1b)
- [ ] **Step 3, admin and shop portal:** the payment switch and hold days in settings, the shop's own return rules, payment and refund state
      on orders, the admin's Refund button, charges and held money on payouts, labels for `AWAITING_PAYMENT` and `ONLINE`, a list of `FAILED` refunds
- [ ] Email to the shop when the admin refunds one of its orders. Today it only shows in the payout
- [ ] **Step 4, memberships and subscriptions.** `OnlinePayment.orderId` is required today and must become one of several targets
- [ ] **Step 5, mobile app:** native library and a new build
- [ ] **Step 6, Route**, only after Razorpay approves the company

Before going live:

- [ ] Owner: ask Razorpay whether an online payment may be refunded in **cash** at the shop, and keep the written answer. Their terms send refunds to the original method and forbid processing transactions to give customers cash ([ADR 0016](adr/0016-return-policy-by-category.md), open points)
- [ ] Owner: ask the CA and Razorpay whether the company may hold shops' money until the payout. **If not, online payment cannot go live without Route**
- [ ] Owner: ask Razorpay support about the Rs 40 lakh rule, and whose turnover counts: all sales, or only the company's commission
- [ ] Owner: ask the CA about GST and TCS on these sales, and the questions in ADR 0016
- [ ] Terms, Privacy and Refund pages on the web store. Razorpay usually asks for them in KYC (not confirmed in its docs)
- [ ] KYC, live keys on `haat-api`, the live webhook, and a test on staging first (CI applies the migration before each deploy)
- [ ] Run `/cron/payments` every 5 to 10 minutes and check its effect on Neon cost

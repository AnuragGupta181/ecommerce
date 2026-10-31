# 0006. Customer trust: pay-later risk, customer tags and shop memberships

- Status: Proposed
- Date: 2026-10-31
- Deciders: repository owner

## Context

Some customers cancel or refuse cash-on-delivery orders again and again, which costs the shop a
trip and holds stock. Shops also want to know who their regulars are, who is new and who stopped
coming. And a shop wants to sell a yearly membership: the customer deposits money (for example
₹10,000) and gets a bonus (for example ₹1,000) to spend at the shop. There is no payment gateway
yet (ADR 0005), so money is collected in cash or by UPI to the shop.

## Decision

1. **Pay-later risk is counted from the customer's own cancels.** `Order.cancelCause` records who
   caused a cancel: `CUSTOMER`, `REFUSED` (would not take it at the door or the counter, marked by
   the shop or admin, only from OUT_FOR_DELIVERY or READY_FOR_PICKUP), `NOT_COLLECTED` (unpaid
   pickup cancelled by the sweep) or `SHOP`. `codRisk()` in `modules/customers/customer-risk.ts`
   is pure and unit tested. The rules are fixed in code, not settings, by the owner's choice:
   strikes in the last 30 days, a customer cancel within 5 minutes of placing does not count, 2
   strikes is WATCH, 3 strikes or 1 refusal turns pay-later off until 60 days after the last
   strike (`User.codBlockedUntil`, only ever pushed later by a cancel).
2. **Pay-later off means prepaid only, never a blocked account.** COD, UPI on delivery and pay at
   shop are refused with `409 PREPAID_ONLY`; the quote returns `payLater` so the app offers only
   UPI to the shop first. Delivery orders can now be `UPI_TO_SHOP` too: the customer pays the
   shop's UPI, says so, the shop confirms, and only then can a rider be assigned. An unpaid pickup
   switched to delivery stays UPI first for such a customer.
3. **Three sources, one check.** `payLaterBlock()` puts the admin's defaulter flag first, then the
   shop's own block (`VendorCodBlock`, that shop only), then the automatic pause. Shops see the
   risk badge on each order, can turn pay-later off for a customer at their shop, and can report a
   customer (`CustomerReport`). Only an admin marks a defaulter (`User.isDefaulter`), because it
   affects every shop; the admin can also lift the automatic pause early. All of it is audited.
   The customer's own profile never shows the flags; the app only sees the quote's `payLater`.
4. **Customer tags** (next phase) are computed per shop and for the platform from counter bills
   with a phone number and online orders, into a stats table refreshed on each sale and nightly.
   One activity tag: New (first purchase in the last 30 days), Daily (20+ days in 30), Active
   (4+ visits in 30), Occasional (1-3), Slipping (was Active or Daily, now half the visits or 15
   days away), Lost (60 days with no purchase). Extra tags: Member, VIP (top 10% spend over 90
   days at the shop), and the risk levels above. Rules are fixed in code like the risk rules.
5. **Memberships are per shop** (later phase). A wallet usable at many shops would be a
   semi-closed prepaid instrument under RBI rules, which needs a licence; an advance usable only
   at the shop that took it is not. The deposit is the customer's money: it never expires and is
   refunded on request with the owner PIN. The bonus is the shop's: it expires with the
   membership, at most a fixed share of each bill can be paid from it, and a refund forfeits it.
   Membership balance is a payment part like coins, so GST stays on the full price.
6. **No Redis cache for any of this.** Risk, balances and blocks must be read fresh inside the
   transaction that relies on them (ADR 0002 caches only slow-changing shared data).

## Consequences

- Good: one pure rule decides pay-later for checkout, the shop and the admin; nobody loses access
  to their account; a shop's block never spreads to other shops.
- Bad or risky: cancels before this change have no cause and never count; the UPI-first flow
  relies on the shop confirming money by hand until a gateway exists; an unpaid UPI-first
  delivery is not auto-cancelled yet, the shop cancels it.
- Legal check: the owner should confirm the membership terms (refunds, expiry, GST on the deposit)
  with a CA before selling memberships.
- Follow-up tasks: see PLAN.md, Customer trust.

## Alternatives considered

- Admin-tunable thresholds: the owner chose fixed rules so shops see the same behaviour everywhere.
- Blocking defaulters' accounts: too harsh for a customer who still pays upfront.
- Platform-wide membership wallet: needs an RBI licence (semi-closed PPI).

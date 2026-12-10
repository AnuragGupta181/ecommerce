# Mobile app test report (10 Dec 2026)

Manual end-to-end run of the customer app on a real Android phone (Realme RMX3193, dev build over
USB, driven with adb and Maestro) against a local backend (Docker Postgres + Mailpit). Shop and
admin steps were done through the API.

## Result

| Area | Flow | Result |
|---|---|---|
| Shopping | Onboarding, location, search and suggestions, product page with 3 shops | Pass |
| Shopping | Guest gate, sign up, intent resumes and adds to basket | Pass |
| Shopping | Coupon WELCOME100, coins, delivery fee, price details (532 − 100 + 15 = 447) | Pass |
| Shopping | Checkout with address, COD order, emails to customer, shop and admin | Pass |
| Shopping | Pickup order, no delivery fee, pickup code, coins toggle (₹159 − ₹8) | Pass |
| Shopping | Categories, category listing, sort by price | Pass |
| Post-order | Shop moves order to Delivered, rider assigned, coins credited | Pass |
| Post-order | Review, invoice PDF, return request, chat with shop | Pass |
| Post-order | Support ticket from an order (TKT-2026-000001) | Pass after fix 1 |
| Post-order | Cancel with reason, notification, status timeline | Pass |
| Post-order | Order page follows the shop live | Pass after fix 2 |
| Account | Logout, login by phone, wrong password error | Pass |
| Account | Forgot password with code, login with new password | Pass |
| Account | Edit profile, wishlist, coins, offers, memberships (empty) | Pass |
| Extras | Notifications list, open from a notification, mark all read | Pass |
| Extras | Refer & earn card and code | Pass (see minor notes) |
| Extras | Subscription: plan, skip a date (₹3,660 → ₹3,538), subscribe, cancel with reason | Pass after fix 5 |
| Extras | Voice search: permission and "voice model needed" state, Type instead | Pass (speech itself not testable over adb) |
| Deep links | `haat://orders/<id>` with the app open | Pass |

## Bugs found and fixed

| # | Bug | Fix | Commit |
|---|---|---|---|
| 1 | The keyboard covered inputs and Send buttons on chat, tickets, address, auth, profile, checkout, review and membership screens (edge-to-edge Android does not resize the window) | Shared `KeyboardAvoider` on every screen with inputs | `1845484` |
| 2 | The order page never updated on its own while the shop confirmed or dispatched | Poll every 15 s while focused, stop at final statuses | `f87b670` |
| 3 | "Pay the shop by UPI now" was offered for a shop with no UPI ID, then the order failed | Quote returns `upiToShop`; app and web hide the option | `3b38ab7` |
| 4 | "Order placed" said "to pay on delivery" for pickup orders; pickup card offered UPI without a UPI ID; "1 products", "1 items" | Copy follows the payment method; singular counts | `ee78c6e` |
| 5 | Bottom sheets with a text field (cancel subscription reason, cancel order "Other", coupon, location) sat under the keyboard | `Sheet` wraps its content in `KeyboardAvoidingView` | see `git log -- mobile/src/components/ui/sheet.tsx` |

## Open notes (not fixed)

- Home: the same product shows a different shop and price on Home (nearest shop, closed) and in
  search (an open shop). Worth one rule for which offer a card shows.
- Refer & earn opens a screen titled "Edit profile".
- After a password reset the login form is empty; the email could be prefilled.
- Cancel reasons for a pickup order include "Delivery is taking too long" and "change address".
- Offers list still shows WELCOME100 ("First order only") to a customer who has ordered.
- Checkout counts units ("Items (4)") while the order page counts lines ("Items (1)").
- The floating Basket button covers the last row of long lists.
- A cold-start deep link sent during the splash screen did not open the order (seen once).

## Test suites

| Suite | Result |
|---|---|
| mobile typecheck, lint, jest | 61 / 61 |
| web vitest | 117 / 117 |
| backend unit | 178 / 178 |
| backend integration | 190 / 190 |

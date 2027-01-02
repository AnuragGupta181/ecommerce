# API Reference

- **Base URL:** `/api/v1`
- **Body format:** JSON. **Money is integer paise.**
- **Auth:** `Authorization: Bearer <accessToken>`. Access tokens live 15 min. Refresh with `POST /auth/refresh`.

**Success:**

```json
{ "data": ..., "meta": { "page": 1, "limit": 20, "total": 134, "totalPages": 7 } }
```

**Error:**

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Enter a valid email", "details": [{ "path": "email", "message": "..." }] } }
```

| Code | HTTP |
|---|---|
| `BAD_REQUEST` | 400 |
| `UNAUTHORIZED` | 401 |
| `FORBIDDEN`, `PIN_REQUIRED` | 403 |
| `NOT_FOUND` | 404 |
| `CONFLICT`, `OUT_OF_STOCK`, `INVALID_TRANSITION`, `PRICE_CHANGED` | 409 |
| `VALIDATION_ERROR`, `COUPON_INVALID`, `IDEMPOTENCY_KEY_REUSED` | 422 |
| `RATE_LIMITED` | 429 |
| `INTERNAL_ERROR` | 500 |

`PIN_REQUIRED`: a STAFF member did an owner-only counter step (a discount above `staffMaxDiscountBps` or a lowered price on a bill, a money refund or a return after `counterReturnDays`, stock out, batch write-off, OUT/SET adjust). Send the owner's PIN as `ownerPin` in the same body; five wrong PINs lock it for 15 minutes.

When the access token has expired, the `UNAUTHORIZED` response carries `details.reason = "TOKEN_EXPIRED"`.

**Access legend:** 🌐 public (guest OK; personalised when a token is sent) · 👤 customer token · 🏪 vendor token · 🛡 admin token

**List queries** accept `page` (default 1) and `limit` (default 20, max 100).

---

## Auth: `/auth`

| Method | Path | Access | Body / Notes |
|---|---|---|---|
| POST | `/register/code` | 🌐 | `{ name, email, phone, password, referralCode? }`: checks every field, then emails a 6-digit code (10 min). 409 when the email or phone is taken, 503 when the email could not be sent |
| POST | `/register` | 🌐 | the same body plus `otp` → `{ user, accessToken, refreshToken }`. A wrong or expired code is a 422 on `otp`; five wrong tries end the code |
| POST | `/login` | 🌐 | `{ identifier (email or phone), password }` → session |
| POST | `/refresh` | 🌐 | `{ refreshToken }` → new session. Tokens rotate on every refresh. Reusing an old token revokes all sessions, except within 10 s of its rotation: parallel requests racing to refresh then each get a fresh session. Logged-out tokens get no grace |
| POST | `/logout` | 🌐 | `{ refreshToken }` → 204 |
| GET | `/me` | 👤 | current user (includes `referralCode`) |
| POST | `/password/forgot` | 🌐 | `{ email }`: emails a 6-digit OTP (10 min) |
| POST | `/password/reset` | 🌐 | `{ email, otp, password }` |
| POST | `/password/change` | 👤 | `{ currentPassword, newPassword }` |

Passwords must be at least 8 characters and contain at least one letter and one number.

**Rate limits and lockout** (shared across instances through Redis; per instance when Redis is down), all answered with **429 `RATE_LIMITED`**:

| Scope | Limit |
|---|---|
| register, login, password forgot/reset, vendor signup, vendor PIN | 30 per 15 min per IP |
| `/auth/refresh` | 60 per min per IP |
| `GET /products/suggestions` | 60 per min per IP |
| `POST /orders` | 10 per min per user |
| AI product suggest (admin, vendor) | 20 per min per user |
| every `/api/v1` call | 300 per min per IP, counted per instance |
| login for one account | locked 15 min after 10 wrong passwords, from any IP |

Edge rules (Vercel Firewall), the web store's Cloudflare Turnstile check and the full design: [RATE_LIMITING.md](RATE_LIMITING.md).

`/password/forgot` sends at most one code a minute and five an hour per account; extra requests still answer 200 but send nothing.
`/register/code` sends at most one a minute (the first code stays valid) and answers 429 after five in an hour for one email.

## Storefront (guest-browsable)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/home` | 🌐 | `{ banners: { carousel, strip }, categories, rails: [{ key, title, items, query }] }` |
| GET | `/settings` | 🌐 | public store settings (fees, thresholds, coin rules, referral bonuses, payment toggles; `returnPolicy` and `returnHours`: the store's default return rule) |
| GET | `/categories` | 🌐 | tree: top-level categories with `children`. `/categories` and `/settings` are CDN-cached for 5 minutes |
| GET | `/categories/:slug` | 🌐 | category with parent and children |
| GET | `/brands` | 🌐 | active brands |
| GET | `/products` | 🌐 | see listing query below |
| GET | `/products/facets` | 🌐 | `{ brands: [{ slug, name, count }], price: { min, max } }` for the same query |
| GET | `/products/suggestions?q=` | 🌐 | `{ products: [{ id, slug, name, imageUrl, price, mrp, inStock }], categories, brands }` (typeahead). Products come from the search index (typos, Hindi, Hinglish, local names), only items sold by an approved shop, priced for `X-Location`; never an AI call. Without the index they come from the same Postgres search as the product list. Ids are cached 5 min per query until the index or catalog changes |
| GET | `/products/trending-searches` | 🌐 | `string[]`: most searched in the last 7 days (Redis), all-time `SearchTerm` when Redis is empty |
| GET | `/search/landing?viewed=` | 🌐 | search screen before typing: `{ recentlyViewed, trending, popularCategories: [{ id, name, slug, imageUrl }], buyAgain, newArrivals }`. `viewed`: up to 10 product ids from the device, newest first, returned in that order. `buyAgain` (delivered orders, latest first) is empty for guests; `newArrivals` follows the home rail rule. Cards are priced for `X-Location` |
| GET | `/products/:slug` | 🌐 | detail: images, variants, rating breakdown, top reviews, offers, `isWishlisted` |
| GET | `/products/:slug/similar` | 🌐 | product cards |
| GET | `/banners?placement=` | 🌐 | live banners |
| GET | `/coupons` | 🌐 | public offers; with a token, first-order offers are left out once the customer has a non-cancelled order |
| GET | `/reviews?productId=&rating=&sort=` | 🌐 | `sort`: `recent` \| `rating_high` \| `rating_low` |

Location lookups, used by the location pickers. Both answer `{ lat, lng, name, pincode }` or `null` (unknown, or the lookup service is off or busy), never an error, and are cached for 30 days:

| Method | Path | Auth | Returns |
|---|---|---|---|
| GET | `/geo/place?lat=&lng=` | 🌐 | town, state and pincode at a point (`{ lat, lng, name, state, pincode }`, or null), rounded to about 100 m before it leaves the API |
| GET | `/geo/pincodes/:pincode` | 🌐 | where a pincode is, to find the nearest served area |

### Listing query (`GET /products`)

| Param | Example | Meaning |
|---|---|---|
| `q` | `aata` | ranked by the search index (ADR 0007): name, generated tags in every language, misspellings, brand, category; few keyword hits also try a vector match. `relevance` sort keeps the index order; other sorts apply to the matches. When the index is off, failing or finds nothing, Postgres matches the same fields: every word must match the start of a word (or the middle of a name); name matches come first, then brand and category, then tags, then listed misspellings. It does not guess unlisted typos. Page 1 counts the term for trending (and for the admin's zero-result report when nothing matched) |
| `category` | `smartphones` | category slug (includes sub-categories) |
| `brand` | `apple,samsung` | comma-separated brand slugs |
| `minPrice`, `maxPrice` | `0`, `49900` | paise |
| `rating` | `4` | minimum average |
| `discount` | `30` | minimum % off |
| `inStock` | `true` | — |
| `featured` | `true` | — |
| `ids` | `id1,id2` | used for "recently viewed" |
| `sort` | `relevance` \| `popular` \| `price_asc` \| `price_desc` \| `newest` \| `discount` \| `rating` | — |

### Product card shape

```json
{ "id": "…", "slug": "…", "name": "…", "brand": "Apple", "imageUrl": "…",
  "price": 7999900, "mrp": 8999900, "discountPercent": 11,
  "ratingAvg": 4.3, "ratingCount": 128, "inStock": true,
  "defaultVariantId": "… (null when several variants)", "variantCount": 1, "isWishlisted": false }
```

## Customer

| Method | Path | Notes |
|---|---|---|
| PATCH | `/profile` | `{ name?, phone?, avatarUrl? }` |
| GET | `/profile/referrals` | `{ referralCode, completedCount, pendingCount, totalCoinsEarned, referrerBonus, refereeBonus, enabled }` |
| POST | `/profile/referrals` | `{ referralCode }`: applies referral code before first order |
| POST | `/uploads/avatar` | multipart `file` (JPEG, PNG, WebP, AVIF or GIF, max 5 MB) → `{ url }`. Every upload endpoint stores the image as WebP, at most 2000 px, without metadata |
| GET/POST | `/addresses` | list / create `{ name, phone, line1, line2?, landmark?, city, state, pincode, type, isDefault }` |
| PATCH/DELETE | `/addresses/:id` | update / delete (the default moves to the next address) |
| POST | `/addresses/:id/default` | make default |
| GET | `/wishlist` | product cards |
| GET | `/wishlist/ids` | `string[]` of product IDs |
| PUT/DELETE | `/wishlist/:productId` | add / remove (204) |
| GET | `/cart?coupon=CODE&useCoins=true` | `{ items: CartLine[], summary: PriceSummary }` |
| GET | `/cart/count` | `{ count }` (badge) |
| GET | `/cart/coupons` | coupons with `applicable` / `reason` for the current cart |
| POST | `/cart/items` | `{ variantId, quantity }` (max 10 per line, stock-checked) |
| PATCH | `/cart/items/:id` | `{ quantity }` |
| DELETE | `/cart/items/:id` | remove line |
| POST | `/cart/items/:id/save-for-later` | moves to wishlist |
| DELETE | `/cart` | clear |
| POST | `/orders/:id/upi-paid` | pickup or UPI-first delivery: `{ reference? }` the customer paid the shop's UPI; the shop confirms. Returns the order |
| POST | `/orders/:id/deliver-instead` | pickup: `{ addressId }` a rider brings it: free when paid, else COD with the shop's fee for that distance (UPI first for a customer whose pay-later is off). Returns the order |
| POST | `/orders/quote` | `{ couponCode?, useCoins?, items?, fulfilment? }`: checkout preview (cart or buy-now items). Each line has `tiers: [{ quantity, price, mrp }]`: units sell first-expiry-first at their batch's price, so one line can be `2 × ₹80 + 3 × ₹100`; `lineTotal` is their sum and `variant.price` the first tier. The placed order stores one `OrderItem` per tier. `payLater` is null, or `{ reason: DEFAULTER \| SHOP \| CANCELS, until }` when this customer must pay the shop by UPI first (ADR 0006). With `useMembership: true`, `membership` `{ id, planName, depositBalance, bonusBalance, available, used, toPay }` shows what the shop membership on the customer's phone pays (bonus at most 10%, then deposit); null without one. Each line's `returns { policy, hours }` is its return rule. `upiToShop` is false when the shop has no UPI ID, so `UPI_TO_SHOP` cannot be chosen (placing it is refused with `SHOP_UNAVAILABLE`). `summary.payable` stays the order total |
| POST | `/orders` | `{ fulfilment?: DELIVERY \| PICKUP, addressId (delivery only), paymentMethod: COD \| UPI_ON_DELIVERY \| UPI_TO_SHOP (delivery) or PAY_AT_SHOP \| UPI_TO_SHOP (pickup), couponCode?, useCoins?, items?, note?, expectedPayable? }`. A pickup has no delivery fee or distance limit and gets a 4-digit `pickupCode`; a mismatched method is 422. A pay-later method (COD, UPI on delivery, pay at shop) for a customer whose pay-later is off is **409 `PREPAID_ONLY`** with `details { reason, until }`. UPI_TO_SHOP needs the shop's UPI ID; a UPI-first delivery gets a rider only after the shop confirms the money. `useMembership: true` pays what the membership allows; the order stores `membershipUsed`, is PAID when nothing is left, and the payment method (and the pay-later check) applies only to the rest. Cancel and return give the membership back its deposit (and the bonus while it is still active) → `{ id, orderNumber, payable, coinsToEarn }`. `expectedPayable` is the quote's `summary.payable` the customer saw; if the server total differs (stock moved to another batch, offer ended, fee changed) the order is **409 `PRICE_CHANGED`** with `details.payable` and nothing is placed. Optional for older app builds. Optional header `Idempotency-Key` (8-100 of `A-Z a-z 0-9 - _`, one per checkout attempt): resending with the same key returns the first order instead of placing another; the same key with a different body is **422 `IDEMPOTENCY_KEY_REUSED`** |
| GET | `/orders?status=active\|delivered\|cancelled\|returns` | order summaries |
| GET | `/orders/:id` | detail: items (`canReview`, `returns { policy, hours, until, quantityLeft, canReturn }`), `returns` (each request: `status` OPEN\|REPLACED\|REFUNDED\|REJECTED\|LAPSED\|CANCELLED, `code` while open, `expiresAt`, `rejectReason`, refund amounts and way), `shopCounter { name, address, point }` (where goods are brought), `timeline`, `history`, `rider { name, phone, whatsapp }`, `pickup` (with `shopPoint { lat, lng }`, or null when the shop has no location), `upiToShop { shopUpi, paid, paymentClaimed }` (UPI-first delivery), `actions { canCancel, canReturn, canClaimUpi, canDeliverInstead }` |
| POST | `/orders/:id/cancel` | `{ reason }`. Allowed in PLACED / CONFIRMED / PACKED |
| POST | `/orders/:id/return` | `{ items: [{ orderItemId, quantity }], reason: CHANGED_MIND \| DAMAGED \| EXPIRED \| WRONG_ITEM, wish: REPLACEMENT \| REFUND, note?, photoUrl? }` ([ADR 0016](adr/0016-return-policy-by-category.md)). `photoUrl` (from `/uploads/return-photo`) is required for DAMAGED and WRONG_ITEM. 409 when the item's rule or time limit does not allow it, when another return of the order is open, or for EXPIRED goods our batch record says were good: then `details { recordedExpiry, needsPhoto }`, and resending with a photo of the printed date is accepted |
| POST | `/orders/:id/return/cancel` | the customer withdraws the open return; the order is delivered again |
| POST | `/uploads/return-photo` | multipart `file` → `{ url }`, for `photoUrl` above |
| GET | `/coins` | `{ balance, lifetimeEarned, pending, history }` |
| GET | `/memberships` | the customer's open shop memberships by the phone on their account: `{ id, status, endsAt, depositBalance, bonusBalance, plan { name }, vendor { id, slug, shopName }, entries }` |
| GET / POST | `/memberships/purchases` | the customer's membership purchases (open first, last 20) / `{ planId }` → 201: starts paying a shop's plan, or reopens the open one. Returns `{ id, status PENDING\|CLAIMED\|CONFIRMED\|REJECTED\|CANCELLED, deposit, bonus, reference, plan, vendor { shopName, upi } }`. 400 without a phone on the account or when the shop has no UPI; 409 while a claimed payment waits for the shop |
| POST | `/memberships/purchases/:id/claim`, `/memberships/purchases/:id/cancel` | `{ reference? }`: "I have paid" tells the shop to check its UPI (CLAIMED) / withdraw an open purchase. 404 for someone else's, 409 once decided |
| GET | `/reviews/mine` | — |
| POST | `/reviews` | `{ productId, rating 1-5, title?, comment? }`. Requires a delivered purchase. Upserts |
| DELETE | `/reviews/:id` | own review |
| GET | `/notifications` | in-app notifications |
| GET | `/notifications/unread-count` | `{ count }` |
| POST | `/notifications/:id/read`, `/notifications/read-all` | — |

### PriceSummary

```json
{ "itemCount": 2, "itemsMrp": 80000, "itemsTotal": 60000, "mrpDiscount": 20000,
  "couponCode": "SAVE10", "couponDiscount": 5000, "couponError": null,
  "coinsAvailable": 120, "coinsRedeemable": 110, "coinsUsed": 110, "coinsDiscount": 11000,
  "deliveryFee": 0, "amountForFreeDelivery": 0, "payable": 44000,
  "totalSavings": 36000, "coinsToEarn": 8 }
```

## Admin: `/admin` 🛡

| Method | Path | Notes |
|---|---|---|
| GET | `/dashboard?days=30` | KPIs with % change, daily series, status breakdown, top products, recent orders |
| GET/POST | `/products` | list (`q`, `categoryId`, `brandId`, `status=active\|inactive\|low_stock\|out_of_stock`, `tagStatus=pending\|ready\|failed`, `gstStatus=todo\|unset\|needs_review\|confirmed`; `q` is ranked by the search index, or by Postgres without it, and also matches SKU and barcode; rows carry `tagStatus`) / create. `gstRateBps?` (one of settings `gstRatesBps`, else 422) and `hsnCode?`: left out, the category's default (else its parent's) applies, and with no default `gstStatus` is `UNSET`. An admin saving a rate confirms it; a rate a shop chose differently from the category is `NEEDS_REVIEW`; variants take `barcode?` and `unit: PIECE\|WEIGHT` (WEIGHT is counter-only, priced per kg; a variant with shop stock cannot change unit). `tracksExpiry?: boolean` marks a perishable product: its batches need an `expiryDate` and bare IN/SET adjustments are 400 |
| GET/PATCH/DELETE | `/products/:id` | detail / update (variants upserted; stock **not** editable here) / delete (archives if ordered) |
| GET/PUT | `/products/:id/search-tags` | generated search tags (ADR 0007): `{ status, attempts, lastError, provider, model, generatedAt, lockedBuckets, buckets: { tagsEn, tagsHi, tagsHinglish, tagsLocal, synonyms, misspellings }, canEdit }`. PUT `{ buckets: { <bucket>: string[] } }` replaces the groups sent (lowercased, deduped, max 15) and locks them against regeneration; audited, reindexed |
| POST | `/products/:id/search-tags/regenerate` | `{ buckets?: TagBucket[] }`: unlocks those groups, asks the model now (a few seconds) and returns the tags; 503 when no AI provider answers, 409 while another generation runs |
| POST | `/products/suggest` | `{ name, categoryId?, brandId? }` → `{ description, highlights, tags, categoryId, perishable }`: a draft for the admin add-product form ("Generate with AI"). Tags mix English, Hindi and Hinglish. A chosen brand and category are sent to the model as context. Nothing is saved (20 per min per user). 503 when no AI provider answers |
| GET | `/search/status` | `{ index: { driver, ok, latencyMs }, ai: { tags, embed }, profiles: { PENDING, READY, FAILED, gaveUp }, zeroResults: [{ term, count }], trending }` (7 days) |
| POST | `/search/reindex` | rebuilds the index into a new collection and swaps the alias: `{ collection, count, ms }` |
| GET/POST | `/categories` | flat list with counts / create `{ name, parentId?, imageUrl?, sortOrder, isActive, gstRateBps?, hsnCode?, returnPolicy?, returnHours? }` (GST: the default for new products. Return rule: `returnPolicy` NONE\|REPLACE\|REFUND and 1 to 720 hours after delivery, null = the parent's; products take the same two fields, null = the category's) |
| PATCH/DELETE | `/categories/:id` | delete blocked while it has products or children |
| GET/POST, PATCH/DELETE | `/brands`, `/brands/:id` | — |
| GET | `/inventory?vendorId=&branchId=&categoryId=&status=all\|in\|low\|out&sort=name\|stock&q=` | **read-only** shop stock (no cost prices); stock belongs to vendors. `sort` defaults to `name`; `stock` lists lowest first. A parent `categoryId` includes its sub-categories |
| GET | `/inventory/summary?vendorId=&branchId=` | `{ lowStock, outOfStock, totalUnits, heldUnits, stockValue }`: `totalUnits` on sale, `heldUnits` received but on hold, `stockValue` both at each batch's cost |
| GET | `/inventory/listings/:id/movements` | stock log of one listing |
| GET | `/inventory/listings/:id/batches?include=open\|all` | a listing's batches in sell order, **without** cost prices |
| GET | `/counter-sales?vendorId=&q=&from=&to=`, `/counter-sales/summary?vendorId=&from=&to=` | every shop's counter bills and numbers, read-only |
| GET | `/inventory/expiring?vendorId=&branchId=&days=` | batches on hand expiring within `days` (default: each shop's `expiryAlertDays`), soonest first, without cost |
| GET | `/orders?q=&status=&riderId=&vendorId=&branchId=&from=&to=` | includes `vendor`, `branch` |
| GET | `/orders/status-counts?vendorId=` | `{ PLACED: 3, … }`, optionally for one shop |
| GET | `/orders/:id` | detail plus `allowedTransitions`, `canAssignRider`, `awaitingUpi`, `canMarkRefused`, `customerRisk` (the customer's pay-later risk at this order's shop), `customerTags` (their tags at that shop, or null), `whatsappLinks`, `notificationLogs` |
| PATCH | `/orders/:id/status` | `{ status, note?, refused? }`. Validated by the state machine. `refused: true` with CANCELLED (only from OUT_FOR_DELIVERY or READY_FOR_PICKUP, else 400) records that the customer would not take it, which turns their pay-later off |
| POST | `/orders/:id/confirm-payment` | pickup or UPI-first delivery: `{ reference? }` the shop saw the money; `paymentStatus` PAID. A UPI-first delivery gets a rider only after this |
| POST | `/orders/:id/hand-over` | pickup: `{ code, reference? }` hands over a READY_FOR_PICKUP order with the customer's code (400 if wrong); unpaid ones are paid at the counter. Status DELIVERED |
| PATCH | `/orders/:id/assign-rider` | `{ riderId, note? }`. Emails and WhatsApps the customer, rider and admin |
| POST | `/orders/:id/resend-notifications` | resends the rider-assignment messages (awaited) |
| PATCH | `/orders/:id/note` | `{ adminNote }` |
| GET/POST | `/riders` | list (`q`, `active`, `vendorId`) with `activeOrders` / create (`vendorId` sets the shop) |
| POST | `/riders/:id/link` | new private schedule link token |
| GET/PATCH/DELETE | `/riders/:id` | detail with recent orders and stats / update / delete (deactivates if they have history) |
| GET | `/customers?q=&blocked=` | with `orderCount` and `totalSpent` |
| GET | `/customers/:id` | addresses, orders, coin history, stats |
| PATCH | `/customers/:id/block` | `{ isBlocked }`. Blocking revokes sessions |
| POST | `/customers/:id/coins` | `{ amount (±), note }` |
| GET/POST | `/coupons` | list (`q`, `status=active\|inactive\|expired`) / create |
| GET/PATCH/DELETE | `/coupons/:id` | detail with redemptions / update / delete (archives if used) |
| GET/POST, PATCH/DELETE | `/banners`, `/banners/:id` | — |
| GET | `/reviews?q=&rating=&hidden=` | — |
| PATCH/DELETE | `/reviews/:id` | `{ isHidden }` / delete. Ratings are recomputed |
| GET/PATCH | `/settings` | store settings (fees, delivery threshold, coin earning/redeeming, referral program rules, payment methods, default return rule `returnPolicy` and `returnHours`) |
| GET | `/notification-logs?status=&channel=&orderId=` | email/WhatsApp delivery log |
| POST | `/uploads` | multipart `file` → `{ url, key }` |


---

## Marketplace (vendors, shops, subscriptions, support)

Design and rules: [MARKETPLACE.md](MARKETPLACE.md). Location-aware endpoints read the shopper's point from the **`X-Location: <lat>,<lng>`** header (or `?lat=&lng=`); without it, prices come from the cheapest shop and fees show each shop's minimum.

### Shape changes to existing endpoints

- **Product card** gains `shop { vendorName, vendorSlug, distanceKm, isOpen, label }` and `shopCount`. `price`/`mrp`/`inStock` come from the best shop for the shopper. Only items an approved shop lists are browsable. `GET /products?vendor=<slug>` gives one shop's items at its own prices.
- **Product detail**: each variant has `offers[]` (every shop selling it, ranked: available, then closed, out of stock, too far; within each, cheapest price plus delivery fee first, then nearest) and `price`/`mrp`/`stock` of the default offer.
- **Offer**: `{ listingId, variantId, price, mrp, discountPercent, inStock, stockLeft (≤5 only), label: AVAILABLE|CLOSED|OUT_OF_STOCK|TOO_FAR, shop }`.
- **Shop** (`shop` objects everywhere): `{ branchId, branchName, vendorId, vendorSlug, vendorName, logoUrl, isOpen, statusMessage, distanceKm, deliveryFee, freeDeliveryAbove, deliverable }`.
- **Cart**: `GET /cart` returns `{ shop, items, summary, deliverable }`. Lines carry `listingId`. `POST /cart/items` takes `{ variantId, quantity, branchId?, replaceCart? }`: without `branchId` the best shop for the location is used. Adding from another shop returns **409 `CART_SHOP_CONFLICT`** with `details { cartShop, newShop }`; resend with `replaceCart: true` to start a new cart.
- **Checkout**: `POST /orders/quote` and `POST /orders` accept `branchId` for "buy now" items; the quote also takes `addressId`. Delivery fee = `max(minDeliveryFee, distanceKm × deliveryRatePerKm)`, free at the shop's `freeDeliveryAbove`. Placing fails with **409 `SHOP_UNAVAILABLE`** when the shop is closed or too far.
- **Addresses** accept `lat` / `lng` (from GPS or the map pin).
- **Home** adds `dailyEssentials` (subscription plans that deliver here) and `shops` (nearby shops).
- **Session user** adds `vendorId`, `vendorRole` (`OWNER` | `STAFF`) and `isSuperAdmin`.

### Public and customer

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/vendors/signup` | 🌐 | `{ owner { name, email, phone, password }, shop { shopName, phone, email, address, gstScheme?, gstin? (check digit verified), pan?, gstEnrolmentNo?, … }, branch { name, address, city, state, pincode, lat, lng, … } }` → vendor `PENDING` |
| GET | `/vendors/:slug` | 🌐 | shop page: branches with status, distance, `address`, `city`, `state`, `pincode`, `lat` and `lng`, listing count, plan count, `membershipPlans: [{ id, name, deposit, bonus, durationDays }]` (active plans the shop sells at its counter) |
| GET | `/branches/nearby?limit=` | 🌐 | shops that deliver to the point, open first |
| GET | `/offers?variantId=` | 🌐 | every shop selling a variant, ranked. `price`/`mrp` are what the next unit sells at, so a batch offer shows here; `limitedOffer: { quantity, regularPrice, regularMrp } \| null` when only some units are at that price |
| GET | `/cart/shops` | 👤 | other shops that can fill the cart: `availableItems`, `itemsTotal`, fee, distance |
| POST | `/cart/shop` | 👤 | `{ branchId }` moves the cart to another shop |
| GET | `/plans?q=&vendor=` | 🌐 | daily essentials (subscription plans), deliverable first |
| GET | `/plans/:id` | 🌐 | plan with `prices[]` per period, product, shop |
| POST | `/subscriptions/quote` | 👤 | `{ planId, period, startDate, weekdays (Mon=1…Sun=64), quantity, slot?, skipDates[], paymentPlan, addressId? }` → every date, `breakdown { deliveries, goodsTotal, deliveryTotal, total }`, `instalments[]` |
| POST | `/subscriptions` | 👤 | same body + `addressId` → subscription with its schedule |
| GET | `/subscriptions`, `/subscriptions/:id` | 👤 | list with `nextDelivery` / detail with `deliveries[]`, `pauses[]`, `payments[]`, `ledger { charged, paid, balance, expectedTotal, dueNow, instalments[] }` |
| POST | `/subscriptions/:id/skip` | 👤 | `{ date, skip }`. Until 20:00 IST the evening before |
| POST / DELETE | `/subscriptions/:id/pauses`, `/subscriptions/:id/pauses/:pauseId` | 👤 | pause `{ fromDate, toDate }` (skips those drops) / undo |
| POST | `/subscriptions/:id/cancel`, `/subscriptions/:id/renew` | 👤 | cancel `{ reason }` (future drops cancelled) / renew with the same settings |
| POST | `/tickets` | 👤 | `{ category, subject, message, orderId?, subscriptionId? }`. `ORDER_ISSUE` and `SUBSCRIPTION_ISSUE` go to the shop (MINOR); others to the platform (MAJOR) |
| GET | `/tickets`, `/tickets/counts`, `/tickets/:id` | 👤 | own tickets and thread |
| POST / PATCH | `/tickets/:id/messages`, `/tickets/:id/status` | 👤 | reply (reopens a resolved ticket) / close |
| POST | `/chat/vendors/:vendorId` | 👤 | open the conversation with a shop |
| GET | `/chat`, `/chat/unread`, `/chat/:id/messages?after=` | 👤 | conversations / unread total / messages (poll with `after`) |
| POST | `/chat/:id/messages`, `/chat/:id/read` | 👤 | `{ body, orderId? }` / mark read |
| GET | `/documents/:kind/:id` | 👤 🏪 🛡 | PDF download. `kind`: `invoice` (order: tax invoice, bill of supply or bill by the shop's GST type at order time; a plain invoice when a product had no GST rate), `statement` (subscription), `receipt` (payment), `payout`, `bill` (counter sale) |
| POST | `/documents/:kind/:id/link` | 👤 🏪 🛡 | `{ url, expiresInSeconds }`: a 15-minute link the app opens in the browser |
| GET | `/documents/download?t=` | link | the PDF behind a signed link |
| GET | `/rider-schedule/:token?date=` | rider link | the rider's day: subscription drops, open orders, the month ahead |
| POST | `/rider-schedule/:token/deliveries/:id/delivered` | rider link | marks a drop delivered (stock deducted) |
| GET / POST | `/cron/daily` (and `/cron/pickups`: pickup reminders, unpaid cancellations, overdue flags; safe every few minutes) | `Authorization: Bearer <CRON_SECRET>` | reminders for tomorrow, stock warnings, instalment reminders, completes finished subscriptions, expires batches and sends expiry alerts, sweeps pickups, rebuilds customer tags |

### Vendor portal: `/vendor` 🏪

All routes are scoped to the caller's shop. Suspended or rejected shops are read-only.

| Method | Path | Notes |
|---|---|---|
| POST | `/profile/pin` | owner only: `{ pin (4-6 digits), currentPin? }` sets the owner PIN; the profile shows `pinSet`, never the hash |
| GET / PATCH | `/profile` | shop profile (`staffMaxDiscountBps` and `counterReturnDays` are owner-only; `subscriptionsEnabled` turns on daily needs; `expiryAlertDays` 1-90 sets the first expiry warning; `gstScheme` REGULAR\|COMPOSITION\|UNREGISTERED; `billPrefix` 2-10 letters/digits for bill numbers; `counterUpi` for the counter QR, else `payoutUpi`) |
| GET | `/profile/dashboard?days=` | today's to-dos, period sales and earnings, stock, unread chats, open tickets, series |
| GET / POST / DELETE | `/staff`, `/staff/:id` | staff logins (owner only) |
| GET / POST / PATCH | `/branches`, `/branches/:id` | location, hours (`opensAt`/`closesAt`), radius, `deliveryRatePerKm`, `minDeliveryFee`, `freeDeliveryAbove` |
| PATCH | `/branches/:id/online` | `{ isOnline, reason?, offlineMessage? }` |
| GET | `/listings?branchId=&categoryId=&status=&sort=name\|stock&q=` | own stock with cost prices. Each row has `offer: { price, mrp, quantity } \| null` when a batch with its own price is next to sell |
| GET | `/listings/summary`, `/listings/catalog?q=&branchId=` | stock summary (`totalUnits` packs, `looseGrams` loose goods, `heldUnits`, `stockValue`) / catalog search to list existing products | Catalog `q` is ranked by the search index, or by Postgres without it (Hindi, Hinglish, misspellings, SKU, barcode); `/listings?q=` matches the same words.
| POST / PATCH / DELETE | `/listings`, `/listings/:id` | `{ branchId, variantId, price, mrp, costPrice?, stock, lowStockThreshold, isAvailable }`. A PATCH of `price`/`mrp` is 400 if any batch on sale without its own offer would then sell above its printed MRP (the message names the batch) |
| POST | `/listings/:id/adjust` | `{ mode: IN \| OUT \| SET, quantity, reason }` (manual change, logged). IN adds a new batch at the listing's cost; OUT takes first expiry first |
| GET | `/listings/:id/movements` | every change: SALE, CANCEL, RETURN, SUBSCRIPTION, COUNTER_SALE, IN, OUT, SET, HOLD, RELEASE. One row per batch touched, with `batchId` and `batchDelta` |
| GET | `/listings/:id/batches?include=open\|all` | batches in the order they sell: on sale (first expiry first), then on hold, then expired or recalled; `open` (default) hides empty ones |
| POST | `/listings/:id/batches` | receive goods `{ quantity, batchNo?, mfgDate?, expiryDate?, costPrice?, mrp?, salePrice?, supplier?, invoiceNo?, note?, hold? }` (dates `YYYY-MM-DD`) → 201 `{ batch, stock }`. 400 if already expired, or if the batch would sell above its MRP (`salePrice` or the listing price vs `mrp` or the listing MRP) and `hold` is false. `costPrice` defaults to the listing's |
| PATCH | `/listings/:id/batches/:batchId` | `{ salePrice?: number \| null, mrp?: number \| null }` sets or clears a batch's offer price and printed MRP → the batch. 400 above MRP, or for an expired or recalled batch. The listing's `offerPrice`/`offerQty` follow the first batch in sell order |
| POST | `/listings/:id/batches/:batchId/hold` | take an ACTIVE batch off sale; it stays counted → `{ batch, stock }` |
| POST | `/listings/:id/batches/:batchId/release` | put an ON_HOLD batch on sale → `{ batch, stock }`. 400 if expired or its MRP is below the listing price |
| POST | `/listings/:id/batches/:batchId/write-off` | `{ quantity?, reason }` removes units for good (all that is left when `quantity` is omitted) → `{ batch, stock, loss }`, `loss` at the batch's cost or null. Works on any batch, including expired |
| POST | `/listings/:id/batches/:batchId/recall` | `{ reason }` withdraws a batch (RECALLED, off sale, units stay counted) → `{ batch, stock, orders }` |
| GET | `/listings/:id/batches/:batchId/orders` | orders that received units of the batch: `[{ orderId, orderNumber, status, placedAt, customer, phone, quantity }]` |
| GET | `/listings/expiring?branchId=&days=` | own batches expiring within `days` (default `expiryAlertDays`): batch row plus `daysLeft`, `listingId`, `branch`, `product`, `sku` |
| POST / GET / PATCH | `/products`, `/products/:id` | products the shop creates (variants are listed at a branch in the same step) |
| POST | `/products/suggest` | `{ name }` → `{ description, highlights, tags, categoryId, perishable }`: a draft for the add-product form, written by the model from the name alone (20 per min per user). Same body and answer as the admin endpoint; tags mix English, Hindi and Hinglish. Nothing is saved; `categoryId` is always an active category or null. 503 when no AI provider answers |
| GET/PUT | `/products/:id/search-tags` | same shape as the admin endpoint; GET works for any catalog product (`canEdit: false` unless the shop created it), PUT only for the shop's own products (403 otherwise). Audited |
| POST | `/products/:id/search-tags/regenerate` | own products only |
| GET … | `/orders`, `/orders/status-counts`, `/orders/:id` | same shape as the admin endpoints |
| PATCH | `/orders/:id/status`, `/orders/:id/assign-rider` | own riders only |
| GET | `/customers?activity=NEW\|DAILY\|ACTIVE\|OCCASIONAL\|SLIPPING\|LOST&vip=true&q=` | the shop's customers (online orders and counter bills with a phone), most recent first: `{ userId?, phone, name, activity, vip, firstAt, lastAt, days30, daysPrev30, spend90, visits90, payLater }`; `meta.counts` per activity (ADR 0006) |
| GET / POST / PATCH | `/membership-plans`, `/membership-plans/:id` | shop membership plans `{ name, deposit, bonus, durationDays (30-1095, default 365), isActive }` in paise; create and edit are owner-only (403 for staff). Changing a plan never changes what members bought (ADR 0006) |
| GET | `/memberships?status=ACTIVE\|EXPIRED\|CLOSED&q=` | members, newest first; `meta.held { members, deposits, bonuses }` is what the shop holds for open memberships |
| GET | `/memberships/lookup?phone=&total=` | the open membership on a phone with `available` for a bill of `total`, or null |
| POST | `/memberships` | `{ planId, phone, name?, mode: CASH\|UPI, reference?, branchId, series? }` → 201: sells the plan, or renews the open membership on that phone (deposit and bonus added, end pushed out by the plan's days). The money counts in the counter's shift. WhatsApp and in-app notice |
| GET | `/memberships/:id` | detail with `plan` and the last 100 `entries` (JOIN, SPEND, RETURN, REFUND, EXPIRE with deltas and balances after) |
| POST | `/memberships/:id/refund` | `{ mode: CASH\|UPI, reference?, branchId, series?, ownerPin? }`: pays back the whole deposit, forfeits the bonus, closes it. Staff need the owner PIN (403 `PIN_REQUIRED`). Audited |
| GET | `/membership-purchases?status=OPEN\|PENDING\|CLAIMED\|CONFIRMED\|REJECTED\|CANCELLED` | memberships customers paid for from the app, with `phone` and `customerName` (default OPEN, claimed first) |
| POST | `/membership-purchases/:id/confirm`, `/membership-purchases/:id/reject` | `{ branchId?, reference? }`: the money arrived, so the plan is sold to the customer's phone exactly like `POST /memberships` (renews an open membership) → the membership; 409 if the plan changed since the customer paid. / `{ reason }` tells the customer |
| PUT | `/customers/:id/cod-block` | `{ blocked, reason? }` (reason required to block): this customer pays by UPI first at this shop only. Only customers who ordered from the shop (else 404). Audited |
| POST | `/customers/:id/report` | `{ reason, orderId? }` → 201: asks the admin to look at the customer; one open report per shop and customer (409) |
| CRUD | `/riders`, `/riders/:id`; POST `/riders/:id/link` | own delivery partners |
| GET / POST | `/counter-sales?q=&from=&to=&branchId=`, `/counter-sales/:id` | in-shop bills (`q`: bill number or phone; detail includes `returns`); stock leaves like an online order, first expiry first. Body `{ branchId, items: [{ listingId, quantity, price?, discount? }], extras?: [{ extraId, quantity }], billDiscount?, payments?: [{ mode: CASH\|UPI\|COINS\|OTHER\|MEMBERSHIP, amount, reference? }], method?, cashTendered?, customerName?, customerPhone?, clientId?, series?, expectedTotal? }`. Loose goods: `quantity` in grams, `price` per kg. `discount` is `{ type: FLAT, value: paise }` or `{ type: PERCENT, value: basis points }`. Without `payments`, `method` takes the whole total. A repeated `clientId` returns the first bill. Offline bills (`offline: true`) carry `clientId`, `series`, their own device `number` (`PREFIX/2026-27/C1-000045`, must match the shop, series and financial year of `soldAt`), `soldAt`, and the price charged on every line; no coins or membership. MEMBERSHIP needs `customerPhone` with an open membership at the shop: the bonus pays first, at most 10% of the bill, then the deposit (400 beyond that); the bonus part earns no coins. A line beyond stock is still billed and recorded as a `StockMismatch`. 409 `PRICE_CHANGED` when `expectedTotal` differs, 409 `OUT_OF_STOCK`, 400 for a price above MRP or payments that do not add up. Numbers are `PREFIX/2026-27/000123` or `PREFIX/2026-27/C1-000045` with a `series`. The bill carries `items` (with `tiers`, `taxable`, `tax`), `payments`, discounts, GST, `roundOff`, `changeDue` |
| GET | `/counter-sales/:id/returnable` | each item line with `returnable` quantity left |
| POST | `/counter-sales/returns` | `{ saleId, reason, refundMode: CASH\|UPI\|COINS\|EXCHANGE, lines: [{ saleItemId, quantity }] }` → 201 credit note `PREFIX/2026-27/CN-000001`. Within the shop's `counterReturnDays`; refunds are proportional to what the line was charged (the last units take what is left); stock goes back to the bill's batches; coins earned on what came back are taken back; COINS refunds to the customer's account |
| GET | `/counter-sales/returns?saleId=`, `/counter-sales/returns/:id` | credit notes |
| GET | `/pos/catalog?branchId=` | every listing of the branch for scanning: `{ listingId, productName, variantLabel, sku, codes[], unit, price, mrp, stock, gstRateBps, hsnCode, imageUrl }` |
| GET | `/pos/customer?phone=&total=` | `{ phone, registered, name ("Rahul S."), coinBalance, redeemable, pendingCoins, tags, membership }` for coins at the counter; `tags` `{ activity, vip, lastAt, visits90 }` at this shop, null on a first visit; `membership` `{ id, planName, status, endsAt, depositBalance, bonusBalance, available }` (what this bill of `total` can take), or null |
| GET | `/pos/pickups?branchId=` | waiting pickup orders (no codes) with payment state; runs the shop's pickup reminders and cancellations first |
| GET | `/pos/summary?from=&to=&branchId=` | the counter's numbers: `counter` (bills, sales, discounts, extras, GST, coins, `byPayment`), `returns`, `pickups`, `online`, `netSales`, `topItems` |
| GET | `/pos/shifts?branchId=`, `/pos/shifts/current?branchId=&series=`, `/pos/shifts/:id` | shifts; an open one carries `live` takings (cash, UPI, coins, refunds, `expectedCash`) |
| POST | `/pos/shifts/open` | `{ branchId, series?, openingCash }`; 409 if that counter has an open shift |
| POST | `/pos/shifts/:id/close` | `{ countedCash, note? }` Z-report: stores `expected`, `expectedCash`, `countedCash`, `difference` |
| GET | `/pos/series?series=` | `{ series, prefix, fy, lastSeq }` so a device can number bills offline |
| GET | `/pos/mismatches?all=` | offline bills that sold past stock: `{ id, quantity, unit, product, stockNow, bill }` (open ones unless `all=1`) |
| POST | `/pos/mismatches/:id/resolve` | `{ note? }` marks one reconciled |
| GET | `/pos/lookup?branchId=&code=` | one item by shop barcode, printed barcode or SKU; 404 when none |
| POST | `/pos/stock-in` | `{ branchId, supplier?, invoiceNo?, note?, lines: [{ listingId, quantity, batchNo?, mfgDate?, expiryDate?, costPrice?, mrp?, salePrice?, hold? }] }` → 201 `{ lines: [{ listingId, batchId, quantity, stock }] }`. Every line becomes a batch in one transaction; one bad line saves nothing and the error starts `Line N:` |
| POST | `/pos/stock-out` | `{ branchId, reason: DAMAGED\|EXPIRED\|OWN_USE\|SUPPLIER_RETURN\|OTHER, note?, lines: [{ listingId, quantity, batchId? }] }` → `{ lines, loss, lossKnown }`. Without `batchId` units leave first expiry first from what is on sale |
| POST | `/pos/link-barcode` | `{ branchId, listingId, code }` makes an unknown scan the listing's shop barcode; 409 if another item of the shop has it |
| POST | `/pos/quote` | `{ branchId, items, extras?, billDiscount? }` → priced bill (lines with `parts`, `error`; totals, GST, `roundOff`, `total`, `savings`, `hasErrors`). Saves nothing |
| GET / POST / PATCH / DELETE | `/extras`, `/extras/:id` | bill add-ons `{ name, price (0 = FREE), gstRateBps, hsnCode?, isActive, sortOrder }`; `gstRateBps` must be in settings |
| GET / POST | `/messages…` | the chat endpoints from the shop's side |
| GET / POST / PATCH / DELETE | `/plans`, `/plans/:id` | `{ listingId, name, quantityPerDelivery, slots[], capacity?, prices: [{ period, pricePerDelivery, deliveryFee, deliveryFeeMode: PER_DELIVERY \| PER_PERIOD }] }` |
| GET | `/subscriptions`, `/subscriptions/:id` | subscribers with balance / detail with ledger |
| POST | `/subscriptions/:id/payments` | `{ amount (negative = refund), method, note? }` → receipt `RCPT-…`, customer emailed |
| PATCH | `/subscriptions/:id/rider` | `{ riderId \| null }` (sends the rider the schedule link) |
| GET | `/deliveries?date=&branchId=` | the day's drops, per-product loading totals |
| POST | `/deliveries/delivered` | `{ ids[] }` "today's delivery sent": deducts stock per drop |
| POST | `/deliveries/:id/missed`, `/deliveries/riders/:id/send-link` | `{ note }` / email the schedule link, returns a WhatsApp link |
| GET … | `/tickets…` | minor tickets about the shop, with customer and order context |
| GET | `/payouts`, `/payouts/upcoming?from=&to=`, `/payouts/:id` | settlements; `returns`, `returnCount` and `returnAdjustment` (already in `netAmount`) are the refunds settled with it |
| GET | `/returns?status=&page=`, `/returns/:id` | returns of online orders; the detail has `refund` (what the counter pays), `canReplace` (new items in stock) and each item's `expiryDates` from the batches sold |
| GET | `/returns/lookup?q=` | return code → `{ returnId }`; order number or phone → `{ orders }` with what can still be returned |
| POST | `/returns` | `{ orderId, items, reason, wish, note? }` → 201: a customer who did not ask first; no photo |
| POST | `/returns/:id/quote` | `{ items }` → the refund for fewer units |
| POST | `/returns/:id/accept` | `{ outcome: REPLACE \| REFUND, refundMode?: CASH \| ONLINE, reference?, items?, ownerPin? }`. ONLINE is the shop's own UPI and needs `reference`. Staff need the owner's PIN for a refund (403 `PIN_REQUIRED`). 409 `OUT_OF_STOCK` when nothing is left to replace with. Audited |
| POST | `/returns/:id/reject` | `{ reason }`: final, those units cannot be asked for again. Audited |
| GET / PUT / DELETE | `/return-policies`, `/return-policies/:categoryId` | the shop's own rule per category: GET lists `admin`, `own` and `effective`; PUT `{ policy, hours? }`, never fewer hours than the admin's. New orders only |
| GET | `/reports/gst?month=YYYY-MM` | `.xlsx` GST working: HSN summary of counter sales less credit notes, bill and credit-note registers, online orders with the GST saved at order time (CGST and SGST, or IGST across states). Orders from before it was saved use the product's rate today and say so |
| GET | `/reports/export?preset=this_week\|this_month\|last_month\|custom&from=&to=` | `.xlsx`: summary, sales and profit, best sellers, inventory, subscriptions, settlements |
| POST | `/uploads` | product photos, logo, ID proof (image) |

### Admin additions: `/admin` 🛡

| Method | Path | Notes |
|---|---|---|
| GET / POST | `/vendors` | list (`q`, `status`) / create an approved vendor with owner login and first branch |
| GET / PATCH | `/vendors/:id` | detail with branches, members, stats / update (incl. `commissionBps`) |
| POST | `/vendors/:id/status` | `{ action: approve \| reject \| suspend \| reactivate, reason? }` (reason required for reject/suspend). Approve answers 400 until a GST-registered shop has a `gstin`, or an unregistered one a `gstEnrolmentNo`; creating an approved vendor checks the same |
| GET | `/branches` | every shop, read-only |
| GET … | `/tickets…`; PATCH `/tickets/:id/level` | all tickets with context / `{ level }` escalate or hand to the shop |
| GET / POST | `/payouts`; GET `/payouts/preview/:vendorId?from=&to=`; POST `/payouts/:id/paid` | settlements; `netAmount` > 0 the platform pays the vendor, < 0 the vendor pays the platform |
| GET | `/returns?status=&vendorId=`, `/returns/:id` | returns of every shop |
| POST | `/returns/:id/quote`, `/returns/:id/accept`, `/returns/:id/reject` | as in the vendor portal, without a PIN |
| GET / PUT / DELETE | `/return-policies/:vendorId`, `/return-policies/:vendorId/:categoryId` | see, change or remove a shop's own rules |
| GET | `/reports/platform`, `/reports/vendors/:id` | `.xlsx` workbooks (same presets) |
| GET | `/audit?vendorId=&actorId=&entity=&from=&to=` | **super admin**: who did what |
| GET / POST / DELETE | `/admins`, `/admins/:id`; POST `/admins/:id/restore` | **super admin**: admin accounts |
| GET | `/health/deep` | live Redis ping: `{ cache: { driver, ok, latencyMs } }` |
| GET | `/customers?risk=defaulter\|cod_off&activity=` | rows also carry `isDefaulter`, `codBlockedUntil` and platform `tags { activity, vip, firstAt, lastAt, days30, spend90, visits90 }` (null if they never bought); `activity` filters by the platform tag; detail adds `risk` (below) and `tags` |
| GET | `/customers/:id/risk` | `{ level: NONE\|WATCH\|COD_OFF\|DEFAULTER, strikes, refusals, windowDays, payLater, shopBlock, isDefaulter, defaulterReason }` (ADR 0006) |
| PATCH | `/customers/:id/defaulter` | `{ isDefaulter, reason? }` (reason required to flag): prepaid only on every shop, the account still works. Audited |
| DELETE | `/customers/:id/cod-block` | lifts the automatic pay-later pause early. Audited |
| GET | `/memberships?vendorId=&status=&q=` | every shop's memberships with `vendor`, read-only; `meta.held` totals |
| GET | `/customer-reports?status=OPEN\|RESOLVED&userId=` | shops' reports with customer and shop |
| PATCH | `/customer-reports/:id` | `{ resolution, markDefaulter? }` closes a report, optionally flagging the customer |

`GET /health` (public) makes no network call and reports `cache`: `memory`, `upstash` or `degraded` (this instance saw a Redis error in the last 60 s). A blocked admin, vendor owner or staff member is refused on admin and vendor routes at once (401), without waiting for the access token to expire.

Error codes added: `CART_SHOP_CONFLICT` (409), `SHOP_UNAVAILABLE` (409), `PREPAID_ONLY` (409).

**Date filters** (`from` / `to` on orders, counter sales, payouts, reports and the audit log) accept a calendar day such as `2026-10-18`, meaning that whole day in IST (`to` is inclusive), or a full ISO timestamp.

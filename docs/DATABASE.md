# Database

The database is PostgreSQL on Neon, accessed through Prisma 7 with `@prisma/adapter-pg`. The source of truth is [backend/prisma/schema.prisma](../backend/prisma/schema.prisma).

- Every money column is an **integer number of paise**.
- Coins are integers, where 1 coin = ₹1.
- IDs are `cuid()` strings.

## Entity map

```
User ─┬─< RefreshToken            Category ─< Category (2-level tree)
      ├─< PasswordReset           Category ─< Product >─ Brand
      ├─< Address                 Product ─┬─< ProductImage
      ├─< CartItem >── ProductVariant      ├─< ProductVariant ─< StockMovement
      ├─< WishlistItem >── Product         └─< Review >── User
      ├─< CoinTransaction >── Order?
      ├─< CouponRedemption >── Coupon, Order (1:1)
      ├─< Notification
      ├─< Referral (as referrer / referee) >── Order?
      └─< Order ─┬─< OrderItem (price snapshot) >── ProductVariant, Product
                 ├─< OrderStatusHistory
                 ├─< NotificationLog
                 ├─< Referral?
                 └── Rider?
Settings (single row, id = 1)    Banner    SearchTerm    Product ── ProductSearchProfile (1:1)

Vendor ─┬─< User (VENDOR: OWNER / STAFF)
        ├─< Branch (shop) ─┬─< BranchVariantStock (listing: price, mrp, costPrice, stock) >── ProductVariant
        │                  │        ├─< StockBatch ─< BranchStockMovement
        │                  │        └─< BranchStockMovement
        │                  ├─< CartItem (one shop per cart)
        │                  ├─< Order (vendorId, commission snapshot, payoutId)
        │                  └─< BranchStatusLog, BranchRider
        ├─< Rider (linkToken for the schedule page)
        ├─< SubscriptionPlan ─< SubscriptionPlanPrice (per period)
        │        └─< Subscription ─┬─< SubscriptionDelivery (one row per date)
        │                          ├─< SubscriptionPause, SubscriptionInstalment
        │                          └─< SubscriptionPayment (receipt)
        ├─< Payout ─< Order, SubscriptionDelivery (settled rows)
        ├─< CounterSale ─< CounterSaleItem
        ├─< Ticket ─< TicketMessage            (Ticket also links User, Order?, Subscription?)
        └─< Conversation ─< ChatMessage       (Conversation is unique per User + Vendor)
AuditLog (actor, vendor, action, entity, data)    Counter (document numbering per series and year)
```

## Tables

| Model | Purpose | Notable columns |
|---|---|---|
| `User` | customers, admins, vendor staff | `role` CUSTOMER\|ADMIN\|VENDOR, `vendorId` + `vendorRole` OWNER\|STAFF for vendor logins, `isSuperAdmin`, `isBlocked`, `coinBalance` (denormalised, changed only via `changeCoins`), `referralCode` (unique uppercase, e.g. `GROLO4X8K`). Pay-later risk ([ADR 0006](adr/0006-customer-trust-and-membership.md)): `codBlockedUntil?` (set by cancels, only pushed later), `isDefaulter`, `defaulterReason?`, `defaulterAt?` (admin flag: prepaid only, not blocked) |
| `RefreshToken` | sessions | `tokenHash` (SHA-256), `revokedAt`, `rotatedAt` (set only by rotation, so a racing refresh can be told apart from logout or theft), `expiresAt` |
| `PasswordReset` | OTP reset | `otpHash`, `attempts` (max 5), `expiresAt` (10 min) |
| `EmailVerification` | sign-up OTP, before the account exists | `email`, `otpHash`, `attempts` (max 5), `expiresAt` (10 min), `usedAt` |
| `Address` | address book | `isDefault` (one per user, enforced in the service), `lat`/`lng` delivery point |
| `Category` | 2-level tree | `parentId`, `sortOrder`, `isActive`, `gstRateBps?` and `hsnCode?` (GST default for new products; a child without one uses its parent's), `returnPolicy?` NONE\|REPLACE\|REFUND and `returnHours?` (null = the parent's, then the store's; [ADR 0016](adr/0016-return-policy-by-category.md)) |
| `Brand` | — | `slug` unique |
| `Product` | catalog item | `specs` JSON `[{label,value}]`, `highlights[]`, `tags[]`. Denormalised: `minPrice`, `minMrp`, `discountPercent` (cheapest active variant), `ratingAvg`, `ratingCount`, `soldCount`. `tracksExpiry`: perishable, every batch must carry an expiry date. `gstRateBps` (prices include GST), `hsnCode?`, `gstStatus` UNSET\|NEEDS_REVIEW\|CONFIRMED (UNSET: nobody chose a rate, so the 0 means nothing). `returnPolicy?`, `returnHours?` override the category's |
| `ProductVariant` | catalog unit (SKU) | `mrp`, `price` are **reference** values; shop prices and stock live on listings. `stock` only matters for orders from before shops. `barcode?` (printed EAN, unique), `unit` PIECE\|WEIGHT (WEIGHT = loose, counter-only: stock in grams, prices and costs per kg; [ADR 0005](adr/0005-counter-pos.md)) |
| `StockMovement` | inventory audit | `type` IN\|OUT\|SET\|SALE\|CANCEL\|RETURN, signed `quantity`, `stockAfter`, `orderId?` |
| `CartItem` | cart line | unique (`userId`, `variantId`), `branchId` (every line of a user's cart shares one shop) |
| `WishlistItem` | — | PK (`userId`, `productId`) |
| `Coupon` | promotions | `type` PERCENT\|FLAT, `value`, `maxDiscount`, `minOrderValue`, window, `usageLimit`, `perUserLimit`, `usedCount`, `firstOrderOnly` |
| `CouponRedemption` | usage per order | unique `orderId`. Deleted when the order is cancelled |
| `CoinTransaction` | coin ledger | `type` EARN\|REDEEM\|REFUND\|REVERSE\|ADJUST\|BONUS, signed `amount`, `balanceAfter` |
| `Referral` | customer referral program | `referrerId`, `refereeId` (unique), `status` PENDING\|COMPLETED\|REVERSED, `orderId` (unique, first delivered order), `referrerCoins`, `refereeCoins`, timestamps |
| `Order` | — | `orderNumber` (`HTyymmddNNNNN`), `status`, `paymentMethod`, `paymentStatus`, `shippingAddress` JSON snapshot. Price breakup: `itemsMrp`, `itemsTotal`, `couponDiscount`, `coinsUsed`, `deliveryFee`, `payable`. Also `coinsToEarn`, `coinsEarned`, `riderId`, timestamps. Marketplace: `branchId`, `vendorId`, `distanceKm`, `commissionBps`, `commissionAmount`, `vendorEarning`, `payoutId`, `invoiceNumber` (`INV-yyyy-nnnnnn`). Idempotency: `idempotencyKey` + `requestHash` (sha256 of the body), unique (`userId`, `idempotencyKey`) |
| `Order` (GST) | the shop's GST standing at order time | `gstScheme?` (null on orders before 2027-01-01), `vendorGstin?`, `interState` (IGST instead of CGST and SGST) |
| `Order` (pickup) | collect at the shop | `fulfilment` DELIVERY\|PICKUP, `pickupCode`, `readyAt`, `paymentClaimedAt`, `paymentReference`, `pickupReminderAt`, `pickupOverdueAt`; status `READY_FOR_PICKUP`; payment methods `PAY_AT_SHOP`, `UPI_TO_SHOP` (also a delivery paid to the shop's UPI before a rider takes it) |
| `Order` (membership) | part paid from a shop membership | `membershipId?`, `membershipUsed` (a payment: `payable` still includes it; the rider collects `payable − membershipUsed`) |
| `Order` (cancel) | why it was cancelled | `cancelCause?` CUSTOMER\|REFUSED\|NOT_COLLECTED\|SHOP; the first three count towards the customer's pay-later risk; null on orders cancelled before ADR 0006 |
| `VendorCodBlock` | a shop takes only prepaid orders from one customer | unique (`vendorId`, `userId`), `reason`, `createdById` |
| `CustomerStat` | customer tags, derived | unique (`scope`, `key`): `scope` a vendor id or `platform`, `key` the user id or a counter phone; `firstAt`, `lastAt`, `days30`, `daysPrev30`, `spend90`, `visits90`, `activity` NEW\|DAILY\|ACTIVE\|OCCASIONAL\|SLIPPING\|LOST, `vip`. Rebuilt nightly (`customerStats` cron step) and refreshed after each sale or cancel; safe to delete and rebuild |
| `MembershipPlan` | a shop's membership offer | `vendorId`, `name`, `deposit`, `bonus` (paise), `durationDays`, `isActive` |
| `Membership` | one customer's membership at one shop | `phone` (E.164), `userId?`, `status` ACTIVE\|EXPIRED (bonus gone, deposit left)\|CLOSED (refunded), `endsAt`, `depositBalance`, `bonusBalance` (denormalised, changed only by `moveMembership` with an entry); at most one not CLOSED per shop and phone |
| `MembershipEntry` | membership ledger | `type` JOIN\|SPEND\|RETURN\|REFUND\|EXPIRE, signed `depositDelta` / `bonusDelta`, balances after, `mode` CASH\|UPI for money in or out (counted in the shift), `branchId`, `series`, `counterSaleId?`, `orderId?` |
| `MembershipPurchase` | a membership bought from the app by paying the shop's UPI | `vendorId`, `planId`, `userId`, `phone` (E.164), `deposit` / `bonus` snapshot, `status` PENDING\|CLAIMED\|CONFIRMED\|REJECTED\|CANCELLED, `reference?`, `claimedAt?`, `decidedAt?` / `decidedById?`, `rejectReason?`, `membershipId?` once confirmed. At most one open (PENDING or CLAIMED) per customer and shop |
| `CustomerReport` | a shop asks the admin to look at a customer | `vendorId`, `userId`, `orderId?`, `reason`, `status` OPEN\|RESOLVED, `resolution?`, `resolvedById?`, `resolvedAt?` |
| `OrderItem` | immutable snapshot | `productName`, `variantLabel`, `sku`, `imageUrl`, `mrp`, `price`, `costTotal` (exact cost over the batches sold, for profit; null if any batch lacks a cost), `costPrice` (`costTotal / quantity` rounded, display only), `quantity`, `lineTotal`, and GST: `hsnCode?`, `gstRateBps?`, `taxable?`, `tax?` (rate and tax null when the product had none set) |
| `OrderItemBatch` | which batches filled an order line | `orderItemId`, `batchId` (Restrict: a batch with sales cannot be deleted), `quantity`, `unitPrice`, `costPrice?` |
| `OrderStatusHistory` | timeline | `status`, `note`, `actorId`, `actorRole` |
| `Rider` | delivery partners | `vendorId` (the shop they work for), `phone` unique (E.164), `whatsapp`, `email`, `vehicleType`, `vehicleNumber`, `idProof*`, `isActive`, `linkToken` (private schedule page) |
| `Review` | — | unique (`userId`, `productId`), `isHidden` |
| `Banner` | merchandising | `placement` HOME_CAROUSEL\|HOME_STRIP, `linkType` NONE\|PRODUCT\|CATEGORY\|SEARCH\|URL, window |
| `Notification` | in-app inbox | `type` ORDER\|PROMO\|SYSTEM, `data` JSON (e.g. `orderId`), `readAt` |
| `NotificationLog` | email/WhatsApp delivery log | `channel`, `recipientType`, `status` SENT\|FAILED\|SKIPPED, `error`. Subject and body of codes and private links are redacted |
| `Settings` | store config | fees, thresholds, coin rules, referral rules (`referralEnabled`, `referralReferrerCoins`, `referralRefereeCoins`), default return rule (`returnPolicy`, `returnHours`; `returnWindowDays` is no longer used), payment toggles, admin contacts, `gstRatesBps[]` (allowed GST rates), `counterCoinMaxPerBill`, `counterCoinDailyEarnCap` |
| `SearchTerm` | trending searches | `count` |
| `ProductSearchProfile` | generated search tags, 1:1 with `Product`, cascades on delete ([ADR 0007](adr/0007-smart-search-typesense-ai.md)) | `tagsEn`, `tagsHi` (Devanagari), `tagsHinglish`, `tagsLocal` (Bhojpuri/village), `synonyms`, `misspellings` (lowercase, max 15 each); `lockedBuckets` (bucket names edited by hand, kept on regenerate); `status` PENDING\|READY\|FAILED, `attempts` (auto retry stops at 5), `lastError`; `sourceHash` (product fields the tags came from: a price change keeps READY, a name change goes PENDING); `provider` (`manual` for tags loaded by `scripts/load-search-tags.ts`), `model`, `generatedAt` |
| `Vendor` | a shop owner's business | `status` PENDING\|APPROVED\|REJECTED\|SUSPENDED, `commissionBps` (1000 = 10%), `subscriptionsEnabled`, `expiryAlertDays` (default 7: first warning before a batch expires), `gstScheme` REGULAR\|COMPOSITION\|UNREGISTERED, `gstin?`, `pan?`, `gstEnrolmentNo?` (lets a shop without a GSTIN sell through a platform), `billPrefix?`, `counterUpi?`, `counterReturnDays` (7), `ownerPinHash?` (bcrypt, never returned), `pinFailedCount`, `pinLockedUntil?`, `staffMaxDiscountBps` (1000), pickup policy (`pickupEnabled`, `pickupUnpaidReminderMins` 120, `pickupUnpaidCancelMins` 240, `pickupPaidReminderHours` 24, `pickupPaidHoldHours` 48), payout and ID-proof details |
| `Branch` | a shop location | `vendorId`, `lat`/`lng`, `deliveryRadiusKm`, `deliveryRatePerKm`, `minDeliveryFee`, `freeDeliveryAbove`, `opensAt`/`closesAt` (IST "HH:MM"), `isOnline`, `offlineMessage` |
| `BranchVariantStock` | a **listing**: one shop selling one variant | `price`, `mrp`, `costPrice` (private), `offerPrice?` / `offerMrp?` / `offerQty` (the first sellable batch's terms when they differ from the listing's, denormalised by `branch-stock`), `barcode?` (shop's own code, unique per branch), `stock`, `lowStockThreshold`, `isAvailable`; unique (`branchId`, `variantId`) |
| `BranchStockMovement` | listing stock log, one row per batch touched | `type` IN\|OUT\|SET\|SALE\|CANCEL\|RETURN\|SUBSCRIPTION\|COUNTER_SALE\|HOLD\|RELEASE\|EXPIRE\|WRITE_OFF\|RECALL, signed `quantity` (change to sellable stock), `stockAfter`, `batchId?`, `batchDelta?` (change to the batch's `qtyLeft`), `orderId?`, `subscriptionDeliveryId?`, `counterSaleId?` (returns go back to the bill's batches), `createdById` |
| `StockBatch` | one delivery of a listing's goods ([ADR 0003](adr/0003-stock-batches.md)) | `batchNo?`, `mfgDate?`, `expiryDate?` (DATE, last sellable IST day), `costPrice?` (private), `mrp?` (printed on the batch), `salePrice?` (offer for this batch only, never above its MRP), `qtyReceived`, `qtyLeft` (CHECK ≥ 0), `status` ACTIVE\|ON_HOLD\|EXPIRED\|RECALLED, `supplier?`, `invoiceNo?`, `note?`, `receivedAt` |
| `SubscriptionPlan` / `SubscriptionPlanPrice` | a vendor's recurring offer | plan: `listingId`, `quantityPerDelivery`, `slots[]`, `capacity`; price per `period` WEEKLY\|MONTHLY: `pricePerDelivery`, `deliveryFee`, `deliveryFeeMode` PER_DELIVERY\|PER_PERIOD |
| `Subscription` | a customer's plan | `number` (`SUB-…`), `startDate`/`endDate` (DATE), `weekdays` bitmask (Mon=1…Sun=64), `slot`, locked terms, `paymentPlan` UPFRONT\|TWO_INSTALMENTS\|END_OF_PERIOD, `riderId`, `shippingAddress` snapshot |
| `SubscriptionDelivery` | one drop | unique (`subscriptionId`, `date`), `status` SCHEDULED\|SKIPPED\|DELIVERED\|MISSED\|CANCELLED, `quantity` (listing units), `goodsAmount`, `deliveryFee`, `costTotal?` (batch cost of the units, set when marked Sent), `payoutId?` |
| `SubscriptionPause` / `SubscriptionInstalment` / `SubscriptionPayment` | schedule and money | pause date range; instalment `dueDate` + `amount` (recomputed when the schedule changes); payment `receiptNumber` (`RCPT-…`), signed `amount` (negative = refund), `method` CASH\|UPI\|OTHER |
| `Payout` | settlement with a vendor | `number` (`PAY-…`), period, counts, `grossAmount`, `commissionAmount`, `returnCount`, `returnAdjustment` (inside `netAmount`), `netAmount` (> 0 platform pays vendor), `status` PENDING\|PAID, `reference` |
| `VendorExtra` | bill add-on that is not stock (carry bag) | `name`, `price` (0 = FREE), `gstRateBps`, `hsnCode?`, `isActive`, `sortOrder` |
| `PendingCoins` | coins earned at a counter by a phone with no account | `phone` (E.164), `vendorId`, `counterSaleId`, `amount`, `claimedAt?`, `claimedById?`; claimed at sign-up |
| `StockMismatch` | an offline bill sold more than the stock on hand | `vendorId`, `listingId`, `counterSaleId`, `quantity`, `resolvedAt?`, `resolvedById?`, `note?` |
| `CounterShift` | one counter's shift | `branchId`, `series?`, `openingCash`, `openedAt`, `closedAt?`, `expected` JSON, `expectedCash`, `countedCash`, `difference`, `note` |
| `OrderReturn` / `OrderReturnItem` | goods of an online order brought back to the shop ([ADR 0016](adr/0016-return-policy-by-category.md)) | `code` (6 digits, unique), `status` OPEN\|REPLACED\|REFUNDED\|REJECTED\|LAPSED\|CANCELLED, `reason`, `wish`, `photoUrl?`, `atCounter`, `expiresAt`, `closedById?` / `closedByRole?`, `rejectReason?`, `refundMode?` CASH\|ONLINE, `refundReference?`; money: `goodsAmount`, `deliveryFee`, `refundAmount`, `membershipBack`, `coinsBack`, `commissionBack`, `payoutAdjustment` (signed), `payoutId?`; items `orderItemId`, `quantity`, `amount`, `taxable`, `tax`. `OrderItem.returnPolicy?` / `returnHours?` keep the rule of the day it was sold |
| `VendorReturnPolicy` | a shop's own return rule | unique (`vendorId`, `categoryId`), `policy`, `hours?` (null = the admin's) |
| `CounterReturn` / `CounterReturnItem` | credit note for goods back at the counter | `number` (`PREFIX/2026-27/CN-000001`), `saleId`, `reason`, `refundMode` CASH\|UPI\|COINS\|EXCHANGE, `refundTotal`, `taxable`, `cgst`, `sgst`, `coinsReversed`; items `saleItemId`, `quantity`, `amount`, `taxable`, `tax` |
| `CounterSalePayment` | one part of a split payment | `mode` CASH\|UPI\|COINS\|OTHER\|MEMBERSHIP, `amount`, `reference?` |
| `CounterSale` / `CounterSaleItem` | in-shop bill | `number` (`PREFIX/2026-27/000123`, per shop and financial year; older bills `BILL-…`), unique (`vendorId`, `clientId`) for idempotent saves, `series?`, `offline`, `syncedAt?` (offline bills keep their sale time in `createdAt`), `gstScheme`, `itemsGross`, `itemsMrp`, `lineDiscount`, `billDiscount`, `extrasTotal`, `taxable`, `cgst`, `sgst`, `roundOff`, `cashTendered?`, `changeDue?`, `customerUserId?`, `coinsUsed`, `coinsEarned`, `payoutId?` (coins settled), `returnedTotal`; items: `kind` ITEM\|EXTRA, `listingId?`, `extraId?`, `unit`, `hsnCode?`, `gstRateBps`, `tiers` JSON, `discount`, `taxable`, `tax`, `total`, `method`; items snapshot `price`, `costTotal` (exact batch cost), `costPrice` (per unit, display), `quantity` |
| `Ticket` / `TicketMessage` | support | `number` (`TKT-…`), `category`, `level` MINOR (shop) \| MAJOR (platform), `status`, `orderId?`, `subscriptionId?`, `vendorId?`; messages with `authorRole` CUSTOMER\|VENDOR\|ADMIN\|SYSTEM |
| `Conversation` / `ChatMessage` | customer ↔ shop chat | unique (`userId`, `vendorId`), unread counters per side; messages may reference an `orderId` |
| `AuditLog` | who did what | `actorId`, `actorRole`, `vendorId`, `action` (e.g. `vendor.approve`, `stock.adjust`), `entity`, `entityId`, `data` JSON |
| `Counter` | document numbering | `key` `INV-2026`, `value` (atomic increment) |
| `CronRun` | single-run guard for scheduled jobs | unique (`job`, `runDate` IST `YYYY-MM-DD`), `status` RUNNING\|DONE\|FAILED, `steps[]` (parts finished, so a retry resumes), `leaseUntil` (a RUNNING row past it counts as crashed), `result`, `error` |

## Integrity rules (enforced in services)

- **Stock never goes negative.** It is changed with a conditional `UPDATE … WHERE stock >= n`, which is safe under concurrent checkouts.
- **Listing stock changes only in `branch-stock.service.ts`**, always with a `BranchStockMovement` row. `BranchVariantStock.stock` always equals the sum of `qtyLeft` over the listing's ACTIVE batches; both change in one transaction under the listing's row lock. Sales take from batches first-expiry-first-out and skip any past expiry; cancels go back to the batch they came from. Goods returned from an online order do not go back on sale by themselves; a replacement is an `OUT` movement. Migration `20261101000000_stock_batches` turned existing stock into one ACTIVE "Opening stock" batch per listing. Migration `20261102000000_order_item_batches` backfilled `costTotal` on older sales from the cost the reports used before (`costPrice × quantity`; delivered drops from the listing cost), so reports read one field. Online orders, cancels, returns, subscription drops and counter bills deduct automatically; vendors correct manually with a reason. Admins can read stock but never change it.
- **A sale is settled once:** creating a payout links its orders and drops (`payoutId`) with a conditional update.
- **Subscriptions lock their terms** (price, fee, mode) when created; plan price changes apply to new subscribers only.
- **A returned unit is settled once:** closing an `OrderReturn` is a conditional update on OPEN, and units of open, replaced, refunded and refused returns cannot be asked for again.
- **The coin balance never goes negative.** It uses the same conditional update and writes a ledger row in the same transaction.
- **Coupon global limits** use a conditional `usedCount < usageLimit` increment at order time.
- **Order status updates** are conditional on the previous status (optimistic concurrency).
- **Records referenced by orders are archived instead of deleted:** products, variants, riders and coupons.
- **One order per checkout attempt:** a request with an `Idempotency-Key` that hits the unique (`userId`, `idempotencyKey`) index returns the existing order (ADR 0002).
- **The daily job runs once per IST day:** `claimRun` inserts the `CronRun` row or takes over a FAILED or expired one with a conditional update.
- **Redis never holds the truth.** It caches settings, catalog lists and the shop list and coordinates rate limits; every cached read falls back to Postgres (ADR 0002).

## Indexes

Listing and sorting are covered by `Product(isActive, minPrice | soldCount | createdAt | isFeatured)` and `Product(categoryId, isActive)`. Orders are indexed by `(userId, createdAt)`, `(status, createdAt)` and `riderId`.

**Scaling search:** without the search index, `q` reads every product with its tags (`search-postgres.service.ts`). Measured on a laptop on 2027-01-01 with 5,000 fully tagged products: 0.11 to 0.17 s a search. Past a few thousand products, store the cleaned search text in its own column with a `pg_trgm` GIN index, or bring the search index back.

## Migrations

```bash
pnpm db:migrate --name <change>   # dev: creates and applies a migration (uses DIRECT_URL)
pnpm db:deploy                    # prod/CI: applies pending migrations
pnpm db:seed                      # idempotent demo data + admin
```

Rebrand data migrations (2026-12-02), each changing only untouched default values:
`20261202000000_blue_placeholder_images` (placeholder image URLs to `/DCEAF7/0B3D6B`),
`20261202010000_grolo_store_names` (store, platform shop and branch names; `Settings.storeName`
default `GroLo`), `20261202020000_grolo_coupon_code` (`HAAT50` to `GROLO50`),
`20261202030000_grolo_referral_codes` (`HAAT....` to `GROLO....`, same suffix; the API still
accepts a typed `HAAT` code) and `20261202040000_grolo_support_email` (`support@grolo.local`). On 2026-12-31
`20261231000000_grolo_contact_details` replaced the placeholder support email and phone with the real ones.

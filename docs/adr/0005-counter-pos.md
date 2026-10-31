# 0005. Counter POS: loose goods, GST bills, coins and pickup

- Status: Proposed
- Date: 2026-11-05
- Deciders: repository owner

## Context

Shops sell over the counter as well as online. The counter needs fast scanning, loose goods sold
by weight, GST bills printed on an 80 mm printer, split cash and UPI payments, coins, parked bills,
returns, cash closing, and it must keep billing through a short internet drop. Customers also want
to order online and collect from the shop. Builds on stock batches (ADR 0003).

## Decision

1. **Units.** `ProductVariant.unit` is `PIECE` or `WEIGHT`. Loose (`WEIGHT`) goods are counter-only:
   stock, batches and quantities are grams; price, MRP and cost are paise per kg; money is
   `amountFor(price, grams, "WEIGHT") = round(price × grams / 1000)`. `visibleListingWhere` excludes
   them, so the online catalog, offers, cart and checkout only ever see packs.
2. **GST.** `Product.gstRateBps` (one of `Settings.gstRatesBps`, data not code) and `hsnCode`.
   Prices are inclusive; `gstSplit()` backs out the taxable value and halves the tax into CGST and
   SGST (an odd paisa to SGST). `Vendor.gstScheme`: REGULAR prints a tax invoice, COMPOSITION a
   bill of supply, UNREGISTERED a plain bill. Discounts come off before tax. All in `pricing.ts`.
3. **Bill numbers** are per shop and financial year (IST, from 1 April):
   `PREFIX/2026-27/000123`, with an optional device series (`PREFIX/2026-27/C1-000045`) so devices
   billing offline never collide.
4. **Barcodes.** `ProductVariant.barcode` (printed EAN, unique) and `BranchVariantStock.barcode`
   (the shop's own code, unique per branch). USB scanners type like a keyboard, so the POS needs
   no driver.
5. **Extras** (`VendorExtra`): carry bags and other non-stock bill lines, with price (0 = FREE)
   and GST rate.
6. **Counter bills** are priced by `priceCounterBill()` in `pricing.ts`: FEFO tiers (or the
   cashier's price, never above MRP), line discounts, the bill discount shared over lines by value
   (largest remainder, so GST stays right per line), GST, extras, round off to the rupee. Saving
   locks the listings first, re-prices, checks `expectedTotal`, and verifies the batches taken
   match the tiers priced. `clientId` makes a save idempotent. Payments are split rows; their sum
   must equal the total and cash tendered must cover the cash part.
7. **The POS screen** keeps parked bags in `localStorage` and renders client-only. Totals always
   come from the server quote. The UPI QR is drawn in the browser with `qrcode` (new portal
   dependency) from `upi://pay`; payment is confirmed by the cashier, as there is no gateway yet.
8. **Stock in / stock out** at the counter reuse the batch functions inside one transaction
   (`receiveBatchIn`, `writeOffBatchIn`, `removeStockIn`), listings locked in id order first. A
   failing line rolls back the whole session and is named in the error. An unknown scan becomes
   the listing's shop barcode.
9. **Coins at the counter** are a payment part, not a discount, so GST stays on the full price
   and the platform pays the shop back in its payout (`coinCredit`). No OTP, by the owner's
   choice: the cashier sees only a short name, use is capped per bill, every use is audited, and
   the customer gets a WhatsApp alert. Earning is capped per phone per shop per day, never for the
   shop's staff or cashier, and a number without an account gets `PendingCoins` claimed at
   sign-up.
10. **Pickup orders** are an order `fulfilment`, not a new order type, so stock, coupons, coins,
    invoices and returns stay one path. `canTransitionFor()` narrows the transition table per
    fulfilment; `READY_FOR_PICKUP` → `DELIVERED` needs the customer's code. `pickupAction()` is the
    pure sweep rule: unpaid pickups run from placing (they hold stock) and are cancelled; paid
    ones run from ready and are never cancelled, only handed to delivery. The sweep is idempotent
    and runs from the daily cron, `/cron/pickups`, the in-process scheduler and the POS.
11. **Offline counter.** Each billing laptop is named (series C1, C2…); online bills use that
    series too, so the device knows its last number. Offline, a bill is numbered on the device,
    priced by `frontend/lib/offline-bill.ts` (a mirror of `priceCounterBill` for bills where every
    line carries its price; `tests/unit/offline-parity.test.ts` checks both on random bills),
    printed from the browser and queued in `localStorage` with its `clientId`. The server accepts
    the device number if it matches shop, series and financial year and moves the series counter
    past it. Goods sold beyond stock are billed anyway (they left the shop) and recorded as
    `StockMismatch`. Coins and pickups need the network. A service worker keeps the POS page and
    static files so the page opens with no internet. This is the one place a client computes a
    total, and only for bills made offline; online the counter shows the server's quote.
12. **Records.** A shift's expected cash is opening cash plus cash takings (bills and counter
    pickups) less cash refunds (`shiftExpected`, pure); the counted cash and the difference are
    stored, never adjusted. Returns make a credit note (`CN` series) and refund in proportion to
    what each line was charged, the last units taking what is left (`returnAmount`, pure), so a
    line's refunds never exceed it; stock goes back to the bill's batches through the movements'
    `counterSaleId`. The GST workbook nets credit notes against sales by HSN and rate; online
    orders are split at the product's current rate (no rate snapshot on order items yet).
13. **Owner approval.** STAFF need the owner's PIN for money leaving or prices dropping: a
    discount above `staffMaxDiscountBps`, a lowered price, a money refund, a return after the
    window, stock out and write-offs. The PIN is checked before the transaction so a wrong try
    counts even when the action fails; five wrong tries lock it for 15 minutes. Offline bills are
    recorded, not stopped (the sale already happened); the audit marks them `OFFLINE`. Shelf
    labels print CODE128 with `jsbarcode` (new portal dependency).
14. **Hardware** is driven from the browser (Chrome / Edge) with no helper app: ESC/POS bytes
    (`frontend/lib/escpos.ts`, pure) over WebUSB (printer class 7) or Web Serial, the cash drawer
    kicked by the same printer (`ESC p`), and scale lines parsed by `frontend/lib/scale.ts`
    (common `ST,GS,+ 0.750kg` style formats). Settings stay per laptop. When no device is set up
    or one fails, the browser print page is used, so a bill always prints. Rupee signs print as
    "Rs" because most printer code pages lack the glyph. Built against the protocols, not yet
    tried on the shop's devices; QZ Tray stays the fallback if a printer refuses WebUSB.

## Consequences

- Good: one stock and pricing path for online and counter; GST and units are pure and tested.
- Bad or risky: grams and pieces must never mix, so a stocked variant cannot change unit; any
  code that multiplies price by quantity must use `amountFor`.
- Follow-up tasks: see PLAN.md, Counter POS.

## Alternatives considered

- Decimal kg quantities: floats for stock break the integer rule; grams keep every count exact.
- GST-exclusive prices: Indian retail prints inclusive MRPs, so inclusive is what shops type.

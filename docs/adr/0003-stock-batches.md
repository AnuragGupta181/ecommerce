# 0003. Shop stock held in batches (FEFO)

- Status: Proposed
- Date: 2026-11-01
- Deciders: repository owner

## Context

Local shops (grocery, dairy, chemist) receive the same item many times, each delivery with its own
batch number, manufacturing and expiry date, cost and printed MRP. A listing held one `stock`
number and one `costPrice`, so new goods merged into old ones: no expiry tracking, no way to keep
a new delivery off sale until the old one is gone, no true cost per unit sold, and no trail of
which customer got which batch.

## Decision

1. **`StockBatch` under `BranchVariantStock`.** Each delivery is a batch with `qtyReceived`,
   `qtyLeft`, optional `batchNo`, `mfgDate`, `expiryDate` (IST calendar days), `costPrice`, `mrp`,
   supplier and invoice number. Expiry is optional, for goods that do not expire.
2. **Status decides sellability.** `ACTIVE` batches are on sale. `ON_HOLD` batches are counted in
   inventory but never sold until the vendor releases them. `EXPIRED` and `RECALLED` are retired.
3. **Invariant:** `BranchVariantStock.stock` = sum of `qtyLeft` over the listing's ACTIVE batches.
   The column stays, so cart, catalog, low-stock and reports keep working unchanged. Only
   `branch-stock.service.ts` writes either side, always both in one transaction, after taking the
   listing's row lock. A database `CHECK` keeps `qtyLeft >= 0`.
4. **First expiry, first out.** Sales (orders, counter bills, subscription drops, manual OUT) take
   from ACTIVE batches by earliest expiry; undated goods go last, oldest delivery first. A batch
   past its expiry day is skipped even before the daily job retires it. The maths is pure and unit
   tested in `branch-stock/fefo.ts`.
5. **One movement per batch touched.** `BranchStockMovement` gains `batchId` and `batchDelta`
   (change to the batch). `quantity` stays the change to sellable stock. They differ for HOLD and
   RELEASE (sellable stock moves, units do not) and for a return into a held or expired batch.
6. **Returns go home.** A cancel or return puts units back into the batches the same order or drop
   took them from (net of earlier returns), so cost and expiry stay true. Units no batch is owed,
   restocks and opening stock become a new batch at the listing's cost.
7. **MRP guard.** A batch whose printed MRP is below the listing price cannot go on sale.
8. **Migration** turns each listing's current stock into one ACTIVE "Opening stock" batch at the
   listing's cost.

## Consequences

- Good: expiry, hold/release, batch-level cost and traceability, all inside existing transactions.
- Bad or risky: every stock write now takes a row lock and a few more queries. Movement history
  shows several rows when one change spans batches. Old code running during a deploy can drift
  the invariant; the next sale that runs short fails with `OUT_OF_STOCK` instead of overselling.
- Follow-up tasks (see PLAN.md, Stock batches):
  - Phase 2 (done): `OrderItemBatch` with per-batch price and cost; an exact `costTotal` on order,
    counter-sale and subscription lines (`costPrice` stays as the rounded per-unit figure), so
    profit is never off by rounding; quote check (`PRICE_CHANGED`) at order placement.
  - Phase 3 (done): batch `salePrice` in `pricing.ts`; quotes carry price tiers and the order
    stores one line per price; checkout locks listings (in id order) before pricing; the
    listing's `offerPrice`/`offerQty` follow the first sellable batch; listing price updates are
    checked against batches' MRP. Prices are never cached (ADR 0002), so no invalidation.
  - Phase 4 (done): the daily job marks expired batches `EXPIRED` (units stay counted until a
    write-off) and emails shops on entering the alert window, at 3 days, 1 day and the last day;
    write-off values the loss at batch cost; recall lists the orders that received the batch.
  - Phase 5 (done): portal Batches dialog, Expiring soon card and form fields; app price split
    and limited-offer note.

## Alternatives considered

- Average cost per listing: simple, but hides the real margin and cannot track expiry.
- A separate listing per batch: breaks cart, catalog and reviews, and shows customers duplicates.
- Dropping `BranchVariantStock.stock` and summing batches on read: always correct, but every
  catalog query and sort would need a join and aggregate.

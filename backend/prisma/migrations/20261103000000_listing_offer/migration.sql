-- Batch offer shown on the listing (docs/adr/0003-stock-batches.md, phase 3).
-- AlterTable
ALTER TABLE "BranchVariantStock" ADD COLUMN     "offerMrp" INTEGER,
ADD COLUMN     "offerPrice" INTEGER,
ADD COLUMN     "offerQty" INTEGER NOT NULL DEFAULT 0;


-- Backfill: a batch printed with another MRP is the only override that can exist yet (no batch
-- has an offer price before this release). Take the first batch in sell order per listing.
WITH head AS (
  SELECT DISTINCT ON (b."branchStockId") b."branchStockId", b."mrp", b."qtyLeft"
  FROM "StockBatch" b
  WHERE b."status" = 'ACTIVE' AND b."qtyLeft" > 0 AND (b."expiryDate" IS NULL OR b."expiryDate" >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
  ORDER BY b."branchStockId", b."expiryDate" ASC NULLS LAST, b."receivedAt" ASC, b."id" ASC
)
UPDATE "BranchVariantStock" AS l
SET "offerPrice" = l."price", "offerMrp" = head."mrp", "offerQty" = head."qtyLeft"
FROM head
WHERE head."branchStockId" = l."id" AND head."mrp" IS NOT NULL AND head."mrp" <> l."mrp";

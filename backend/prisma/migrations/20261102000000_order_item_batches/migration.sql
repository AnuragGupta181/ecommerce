-- Batch-level cost on sales (docs/adr/0003-stock-batches.md, phase 2).
-- AlterTable
ALTER TABLE "CounterSaleItem" ADD COLUMN     "costTotal" INTEGER;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "costTotal" INTEGER;

-- AlterTable
ALTER TABLE "SubscriptionDelivery" ADD COLUMN     "costTotal" INTEGER;

-- CreateTable
CREATE TABLE "OrderItemBatch" (
    "id" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "costPrice" INTEGER,

    CONSTRAINT "OrderItemBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrderItemBatch_orderItemId_idx" ON "OrderItemBatch"("orderItemId");

-- CreateIndex
CREATE INDEX "OrderItemBatch_batchId_idx" ON "OrderItemBatch"("batchId");

-- AddForeignKey
ALTER TABLE "OrderItemBatch" ADD CONSTRAINT "OrderItemBatch_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItemBatch" ADD CONSTRAINT "OrderItemBatch_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "StockBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Backfill: older sales keep the cost the reports already used, so every row reads costTotal.
UPDATE "OrderItem" SET "costTotal" = "costPrice" * "quantity" WHERE "costPrice" IS NOT NULL;
UPDATE "CounterSaleItem" SET "costTotal" = "costPrice" * "quantity" WHERE "costPrice" IS NOT NULL;
UPDATE "SubscriptionDelivery" AS d
SET "costTotal" = l."costPrice" * d."quantity"
FROM "Subscription" s
JOIN "SubscriptionPlan" p ON p."id" = s."planId"
JOIN "BranchVariantStock" l ON l."id" = p."listingId"
WHERE d."subscriptionId" = s."id" AND d."status" = 'DELIVERED' AND l."costPrice" IS NOT NULL;

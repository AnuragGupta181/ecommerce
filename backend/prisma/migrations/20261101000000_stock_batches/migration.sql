-- Stock batches (docs/adr/0003-stock-batches.md).
-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('ACTIVE', 'ON_HOLD', 'EXPIRED', 'RECALLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StockMovementType" ADD VALUE 'HOLD';
ALTER TYPE "StockMovementType" ADD VALUE 'RELEASE';

-- AlterTable
ALTER TABLE "BranchStockMovement" ADD COLUMN     "batchDelta" INTEGER,
ADD COLUMN     "batchId" TEXT;

-- CreateTable
CREATE TABLE "StockBatch" (
    "id" TEXT NOT NULL,
    "branchStockId" TEXT NOT NULL,
    "batchNo" TEXT,
    "mfgDate" DATE,
    "expiryDate" DATE,
    "costPrice" INTEGER,
    "mrp" INTEGER,
    "salePrice" INTEGER,
    "qtyReceived" INTEGER NOT NULL,
    "qtyLeft" INTEGER NOT NULL,
    "status" "BatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "supplier" TEXT,
    "invoiceNo" TEXT,
    "note" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockBatch_branchStockId_status_expiryDate_idx" ON "StockBatch"("branchStockId", "status", "expiryDate");

-- CreateIndex
CREATE INDEX "BranchStockMovement_subscriptionDeliveryId_idx" ON "BranchStockMovement"("subscriptionDeliveryId");

-- CreateIndex
CREATE INDEX "BranchStockMovement_batchId_idx" ON "BranchStockMovement"("batchId");

-- AddForeignKey
ALTER TABLE "BranchStockMovement" ADD CONSTRAINT "BranchStockMovement_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "StockBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_branchStockId_fkey" FOREIGN KEY ("branchStockId") REFERENCES "BranchVariantStock"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A batch can never hold negative stock, whatever the application does.
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_qty_check" CHECK ("qtyLeft" >= 0 AND "qtyReceived" >= 0);

-- Backfill: every listing's current stock becomes one ACTIVE opening batch, so the invariant
-- "listing.stock = sum of ACTIVE batches' qtyLeft" holds from the first deploy.
INSERT INTO "StockBatch" ("id", "branchStockId", "costPrice", "qtyReceived", "qtyLeft", "status", "note", "receivedAt", "updatedAt")
SELECT 'opening_' || "id", "id", "costPrice", "stock", "stock", 'ACTIVE', 'Opening stock (before batches)', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "BranchVariantStock"
WHERE "stock" > 0;

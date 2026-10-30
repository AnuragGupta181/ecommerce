-- Batch expiry, write-off and recall (docs/adr/0003-stock-batches.md, phase 4).
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StockMovementType" ADD VALUE 'EXPIRE';
ALTER TYPE "StockMovementType" ADD VALUE 'WRITE_OFF';
ALTER TYPE "StockMovementType" ADD VALUE 'RECALL';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "tracksExpiry" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "expiryAlertDays" INTEGER NOT NULL DEFAULT 7;


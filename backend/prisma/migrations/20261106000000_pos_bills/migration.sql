-- POS bills: discounts, GST, round off, split payments (docs/adr/0005-counter-pos.md).
-- CreateEnum
CREATE TYPE "PaymentMode" AS ENUM ('CASH', 'UPI', 'COINS', 'OTHER');

-- CreateEnum
CREATE TYPE "CounterLineKind" AS ENUM ('ITEM', 'EXTRA');

-- AlterTable
ALTER TABLE "BranchStockMovement" ADD COLUMN     "counterSaleId" TEXT;

-- AlterTable
ALTER TABLE "CounterSale" ADD COLUMN     "billDiscount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "cashTendered" INTEGER,
ADD COLUMN     "cgst" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "changeDue" INTEGER,
ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "extrasTotal" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "gstScheme" "GstScheme" NOT NULL DEFAULT 'UNREGISTERED',
ADD COLUMN     "itemsGross" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "itemsMrp" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lineDiscount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "roundOff" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "series" TEXT,
ADD COLUMN     "sgst" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "taxable" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CounterSaleItem" ADD COLUMN     "discount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "extraId" TEXT,
ADD COLUMN     "gstRateBps" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hsnCode" TEXT,
ADD COLUMN     "kind" "CounterLineKind" NOT NULL DEFAULT 'ITEM',
ADD COLUMN     "mrp" INTEGER,
ADD COLUMN     "tax" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "taxable" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tiers" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "unit" "SellUnit" NOT NULL DEFAULT 'PIECE',
ALTER COLUMN "listingId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "counterUpi" TEXT;

-- CreateTable
CREATE TABLE "CounterSalePayment" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "mode" "PaymentMode" NOT NULL,
    "amount" INTEGER NOT NULL,
    "reference" TEXT,

    CONSTRAINT "CounterSalePayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CounterSalePayment_saleId_idx" ON "CounterSalePayment"("saleId");

-- CreateIndex
CREATE INDEX "BranchStockMovement_counterSaleId_idx" ON "BranchStockMovement"("counterSaleId");

-- CreateIndex
CREATE INDEX "CounterSale_vendorId_customerPhone_idx" ON "CounterSale"("vendorId", "customerPhone");

-- CreateIndex
CREATE UNIQUE INDEX "CounterSale_vendorId_clientId_key" ON "CounterSale"("vendorId", "clientId");

-- AddForeignKey
ALTER TABLE "CounterSalePayment" ADD CONSTRAINT "CounterSalePayment_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "CounterSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: older bills had no discounts, extras or GST split; their total was the goods total
-- and one payment in their single method.
UPDATE "CounterSale" SET "itemsGross" = "total", "taxable" = "total";
INSERT INTO "CounterSalePayment" ("id", "saleId", "mode", "amount")
SELECT 'legacy_' || "id", "id", "method"::text::"PaymentMode", "total" FROM "CounterSale";
UPDATE "CounterSaleItem" SET "taxable" = "lineTotal";

-- Counter POS foundations: units, GST, barcodes, extras (docs/adr/0005-counter-pos.md).
-- CreateEnum
CREATE TYPE "SellUnit" AS ENUM ('PIECE', 'WEIGHT');

-- CreateEnum
CREATE TYPE "GstScheme" AS ENUM ('REGULAR', 'COMPOSITION', 'UNREGISTERED');

-- AlterTable
ALTER TABLE "BranchVariantStock" ADD COLUMN     "barcode" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "gstRateBps" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hsnCode" TEXT;

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "unit" "SellUnit" NOT NULL DEFAULT 'PIECE';

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "gstRatesBps" INTEGER[] DEFAULT ARRAY[0, 500, 1800, 4000]::INTEGER[];

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "billPrefix" TEXT,
ADD COLUMN     "gstScheme" "GstScheme" NOT NULL DEFAULT 'UNREGISTERED';

-- CreateTable
CREATE TABLE "VendorExtra" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL DEFAULT 0,
    "gstRateBps" INTEGER NOT NULL DEFAULT 0,
    "hsnCode" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorExtra_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VendorExtra_vendorId_idx" ON "VendorExtra"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchVariantStock_branchId_barcode_key" ON "BranchVariantStock"("branchId", "barcode");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_barcode_key" ON "ProductVariant"("barcode");

-- AddForeignKey
ALTER TABLE "VendorExtra" ADD CONSTRAINT "VendorExtra_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;


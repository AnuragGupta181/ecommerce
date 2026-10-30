-- Offline counter bills (docs/adr/0005-counter-pos.md).
-- AlterTable
ALTER TABLE "CounterSale" ADD COLUMN     "offline" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "syncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "StockMismatch" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "counterSaleId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMismatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockMismatch_vendorId_resolvedAt_idx" ON "StockMismatch"("vendorId", "resolvedAt");


-- Counter shifts, returns and credit notes (docs/adr/0005-counter-pos.md).
-- CreateEnum
CREATE TYPE "RefundMode" AS ENUM ('CASH', 'UPI', 'COINS', 'EXCHANGE');

-- AlterTable
ALTER TABLE "CounterSale" ADD COLUMN     "returnedTotal" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "counterReturnDays" INTEGER NOT NULL DEFAULT 7;

-- CreateTable
CREATE TABLE "CounterShift" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "series" TEXT,
    "openedById" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openingCash" INTEGER NOT NULL,
    "closedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "expected" JSONB,
    "expectedCash" INTEGER,
    "countedCash" INTEGER,
    "difference" INTEGER,
    "note" TEXT,

    CONSTRAINT "CounterShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounterReturn" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "refundMode" "RefundMode" NOT NULL,
    "refundTotal" INTEGER NOT NULL,
    "taxable" INTEGER NOT NULL DEFAULT 0,
    "cgst" INTEGER NOT NULL DEFAULT 0,
    "sgst" INTEGER NOT NULL DEFAULT 0,
    "coinsReversed" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CounterReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounterReturnItem" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "saleItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "taxable" INTEGER NOT NULL DEFAULT 0,
    "tax" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CounterReturnItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CounterShift_vendorId_branchId_closedAt_idx" ON "CounterShift"("vendorId", "branchId", "closedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CounterReturn_number_key" ON "CounterReturn"("number");

-- CreateIndex
CREATE INDEX "CounterReturn_vendorId_createdAt_idx" ON "CounterReturn"("vendorId", "createdAt");

-- CreateIndex
CREATE INDEX "CounterReturn_saleId_idx" ON "CounterReturn"("saleId");

-- CreateIndex
CREATE INDEX "CounterReturnItem_saleItemId_idx" ON "CounterReturnItem"("saleItemId");

-- AddForeignKey
ALTER TABLE "CounterReturnItem" ADD CONSTRAINT "CounterReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "CounterReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;


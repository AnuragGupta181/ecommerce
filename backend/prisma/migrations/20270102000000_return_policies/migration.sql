-- CreateEnum
CREATE TYPE "ReturnPolicy" AS ENUM ('NONE', 'REPLACE', 'REFUND');

-- CreateEnum
CREATE TYPE "ReturnReason" AS ENUM ('CHANGED_MIND', 'DAMAGED', 'EXPIRED', 'WRONG_ITEM');

-- CreateEnum
CREATE TYPE "ReturnWish" AS ENUM ('REPLACEMENT', 'REFUND');

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('OPEN', 'REPLACED', 'REFUNDED', 'REJECTED', 'LAPSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReturnRefundMode" AS ENUM ('CASH', 'ONLINE');

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "returnHours" INTEGER,
ADD COLUMN     "returnPolicy" "ReturnPolicy";

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "returnHours" INTEGER,
ADD COLUMN     "returnPolicy" "ReturnPolicy";

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "returnHours" INTEGER,
ADD COLUMN     "returnPolicy" "ReturnPolicy";

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "returnHours" INTEGER NOT NULL DEFAULT 48,
ADD COLUMN     "returnPolicy" "ReturnPolicy" NOT NULL DEFAULT 'REFUND';

-- AlterTable
ALTER TABLE "Payout" ADD COLUMN     "returnAdjustment" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "returnCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "OrderReturn" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "vendorId" TEXT,
    "branchId" TEXT,
    "status" "ReturnStatus" NOT NULL DEFAULT 'OPEN',
    "reason" "ReturnReason" NOT NULL,
    "wish" "ReturnWish" NOT NULL,
    "note" TEXT,
    "photoUrl" TEXT,
    "atCounter" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "closedByRole" TEXT,
    "rejectReason" TEXT,
    "refundMode" "ReturnRefundMode",
    "refundReference" TEXT,
    "goodsAmount" INTEGER NOT NULL DEFAULT 0,
    "deliveryFee" INTEGER NOT NULL DEFAULT 0,
    "refundAmount" INTEGER NOT NULL DEFAULT 0,
    "membershipBack" INTEGER NOT NULL DEFAULT 0,
    "coinsBack" INTEGER NOT NULL DEFAULT 0,
    "commissionBack" INTEGER NOT NULL DEFAULT 0,
    "payoutAdjustment" INTEGER NOT NULL DEFAULT 0,
    "payoutId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderReturnItem" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "taxable" INTEGER NOT NULL DEFAULT 0,
    "tax" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OrderReturnItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorReturnPolicy" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "policy" "ReturnPolicy" NOT NULL,
    "hours" INTEGER,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorReturnPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrderReturn_code_key" ON "OrderReturn"("code");

-- CreateIndex
CREATE INDEX "OrderReturn_orderId_idx" ON "OrderReturn"("orderId");

-- CreateIndex
CREATE INDEX "OrderReturn_vendorId_status_createdAt_idx" ON "OrderReturn"("vendorId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "OrderReturn_status_expiresAt_idx" ON "OrderReturn"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "OrderReturn_branchId_closedAt_idx" ON "OrderReturn"("branchId", "closedAt");

-- CreateIndex
CREATE INDEX "OrderReturn_payoutId_idx" ON "OrderReturn"("payoutId");

-- CreateIndex
CREATE INDEX "OrderReturnItem_orderItemId_idx" ON "OrderReturnItem"("orderItemId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderReturnItem_returnId_orderItemId_key" ON "OrderReturnItem"("returnId", "orderItemId");

-- CreateIndex
CREATE INDEX "VendorReturnPolicy_categoryId_idx" ON "VendorReturnPolicy"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReturnPolicy_vendorId_categoryId_key" ON "VendorReturnPolicy"("vendorId", "categoryId");

-- AddForeignKey
ALTER TABLE "OrderReturn" ADD CONSTRAINT "OrderReturn_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderReturn" ADD CONSTRAINT "OrderReturn_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderReturn" ADD CONSTRAINT "OrderReturn_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "Payout"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderReturnItem" ADD CONSTRAINT "OrderReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "OrderReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderReturnItem" ADD CONSTRAINT "OrderReturnItem_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReturnPolicy" ADD CONSTRAINT "VendorReturnPolicy_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReturnPolicy" ADD CONSTRAINT "VendorReturnPolicy_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Starting rules for the launch categories (ADR 0016). Sub-categories without a row here follow their parent.
UPDATE "Category" SET "returnPolicy" = 'NONE', "returnHours" = 24 WHERE "slug" = 'grocery';
UPDATE "Category" SET "returnHours" = 48 WHERE "slug" = 'daily-essentials';
UPDATE "Category" SET "returnPolicy" = 'NONE', "returnHours" = 48 WHERE "slug" = 'innerwear';
UPDATE "Category" SET "returnPolicy" = 'REFUND' WHERE "slug" = 'nightwear';
UPDATE "Category" SET "returnPolicy" = 'REFUND', "returnHours" = 48 WHERE "slug" = 'winter-wear';

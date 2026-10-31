-- Pay-later risk: cancel causes, COD blocks, shop reports. See docs/adr/0006-customer-trust-and-membership.md.

-- CreateEnum
CREATE TYPE "CancelCause" AS ENUM ('CUSTOMER', 'REFUSED', 'NOT_COLLECTED', 'SHOP');

-- CreateEnum
CREATE TYPE "CustomerReportStatus" AS ENUM ('OPEN', 'RESOLVED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancelCause" "CancelCause";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "codBlockedUntil" TIMESTAMP(3),
ADD COLUMN     "defaulterAt" TIMESTAMP(3),
ADD COLUMN     "defaulterReason" TEXT,
ADD COLUMN     "isDefaulter" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "VendorCodBlock" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorCodBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerReport" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orderId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "CustomerReportStatus" NOT NULL DEFAULT 'OPEN',
    "reportedById" TEXT NOT NULL,
    "resolvedById" TEXT,
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "CustomerReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VendorCodBlock_userId_idx" ON "VendorCodBlock"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorCodBlock_vendorId_userId_key" ON "VendorCodBlock"("vendorId", "userId");

-- CreateIndex
CREATE INDEX "CustomerReport_status_createdAt_idx" ON "CustomerReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerReport_userId_idx" ON "CustomerReport"("userId");

-- AddForeignKey
ALTER TABLE "VendorCodBlock" ADD CONSTRAINT "VendorCodBlock_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorCodBlock" ADD CONSTRAINT "VendorCodBlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerReport" ADD CONSTRAINT "CustomerReport_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerReport" ADD CONSTRAINT "CustomerReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


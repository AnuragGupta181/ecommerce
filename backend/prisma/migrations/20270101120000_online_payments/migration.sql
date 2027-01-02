-- CreateEnum
CREATE TYPE "OnlinePaymentStatus" AS ENUM ('CREATED', 'PAID');

-- CreateEnum
CREATE TYPE "OnlineRefundStatus" AS ENUM ('REQUESTED', 'PENDING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "VendorChargeType" AS ENUM ('GATEWAY_FEE', 'SETTLED_ORDER_REFUND');

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'AWAITING_PAYMENT';

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'ONLINE';

-- AlterEnum
ALTER TYPE "CancelCause" ADD VALUE 'UNPAID';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "gatewayFee" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "onlineReturn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "paymentDueAt" TIMESTAMP(3),
ADD COLUMN     "refundAtShop" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "replaceAtShop" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "onlineHoldDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "onlinePaymentEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "onlineReturn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "refundAtShop" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "replaceAtShop" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Payout" ADD COLUMN     "chargesAmount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "OnlinePayment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "gatewayOrderId" TEXT NOT NULL,
    "gatewayPaymentId" TEXT,
    "amount" INTEGER NOT NULL,
    "status" "OnlinePaymentStatus" NOT NULL DEFAULT 'CREATED',
    "method" TEXT,
    "fee" INTEGER,
    "tax" INTEGER,
    "lastError" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnlinePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnlineRefund" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "gatewayPaymentId" TEXT NOT NULL,
    "gatewayRefundId" TEXT,
    "amount" INTEGER NOT NULL,
    "status" "OnlineRefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnlineRefund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorCharge" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" "VendorChargeType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "payoutId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OnlinePayment_orderId_key" ON "OnlinePayment"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlinePayment_gatewayOrderId_key" ON "OnlinePayment"("gatewayOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlinePayment_gatewayPaymentId_key" ON "OnlinePayment"("gatewayPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRefund_gatewayPaymentId_key" ON "OnlineRefund"("gatewayPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRefund_gatewayRefundId_key" ON "OnlineRefund"("gatewayRefundId");

-- CreateIndex
CREATE INDEX "OnlineRefund_status_idx" ON "OnlineRefund"("status");

-- CreateIndex
CREATE INDEX "OnlineRefund_paymentId_idx" ON "OnlineRefund"("paymentId");

-- CreateIndex
CREATE INDEX "VendorCharge_vendorId_payoutId_idx" ON "VendorCharge"("vendorId", "payoutId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorCharge_orderId_type_key" ON "VendorCharge"("orderId", "type");

-- CreateIndex
CREATE INDEX "Order_status_paymentDueAt_idx" ON "Order"("status", "paymentDueAt");

-- AddForeignKey
ALTER TABLE "OnlinePayment" ADD CONSTRAINT "OnlinePayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlineRefund" ADD CONSTRAINT "OnlineRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "OnlinePayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorCharge" ADD CONSTRAINT "VendorCharge_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorCharge" ADD CONSTRAINT "VendorCharge_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorCharge" ADD CONSTRAINT "VendorCharge_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "Payout"("id") ON DELETE SET NULL ON UPDATE CASCADE;


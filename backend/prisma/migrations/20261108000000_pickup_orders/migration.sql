-- Pickup orders (docs/adr/0005-counter-pos.md).
-- CreateEnum
CREATE TYPE "Fulfilment" AS ENUM ('DELIVERY', 'PICKUP');

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'READY_FOR_PICKUP';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentMethod" ADD VALUE 'PAY_AT_SHOP';
ALTER TYPE "PaymentMethod" ADD VALUE 'UPI_TO_SHOP';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "fulfilment" "Fulfilment" NOT NULL DEFAULT 'DELIVERY',
ADD COLUMN     "paymentClaimedAt" TIMESTAMP(3),
ADD COLUMN     "paymentReference" TEXT,
ADD COLUMN     "pickupCode" TEXT,
ADD COLUMN     "pickupOverdueAt" TIMESTAMP(3),
ADD COLUMN     "pickupReminderAt" TIMESTAMP(3),
ADD COLUMN     "readyAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "pickupEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pickupPaidHoldHours" INTEGER NOT NULL DEFAULT 48,
ADD COLUMN     "pickupPaidReminderHours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "pickupUnpaidCancelMins" INTEGER NOT NULL DEFAULT 240,
ADD COLUMN     "pickupUnpaidReminderMins" INTEGER NOT NULL DEFAULT 120;

-- CreateIndex
CREATE INDEX "Order_fulfilment_status_paymentStatus_idx" ON "Order"("fulfilment", "status", "paymentStatus");


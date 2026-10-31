-- Owner PIN and staff limits at the counter (docs/adr/0005-counter-pos.md).
-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "ownerPinHash" TEXT,
ADD COLUMN     "pinFailedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pinLockedUntil" TIMESTAMP(3),
ADD COLUMN     "staffMaxDiscountBps" INTEGER NOT NULL DEFAULT 1000;


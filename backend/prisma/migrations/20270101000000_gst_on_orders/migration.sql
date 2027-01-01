-- GST defaults on categories, a review state on products, and GST saved on each online order.
CREATE TYPE "GstStatus" AS ENUM ('UNSET', 'NEEDS_REVIEW', 'CONFIRMED');

ALTER TABLE "Category" ADD COLUMN "gstRateBps" INTEGER, ADD COLUMN "hsnCode" TEXT;

ALTER TABLE "Product" ADD COLUMN "gstStatus" "GstStatus" NOT NULL DEFAULT 'UNSET';
-- 0% without an HSN was only ever the default; anything else was typed by someone.
UPDATE "Product" SET "gstStatus" = 'NEEDS_REVIEW' WHERE "gstRateBps" > 0 OR "hsnCode" IS NOT NULL;
CREATE INDEX "Product_gstStatus_idx" ON "Product"("gstStatus");

ALTER TABLE "Vendor" ADD COLUMN "pan" TEXT, ADD COLUMN "gstEnrolmentNo" TEXT;

ALTER TABLE "Order" ADD COLUMN "gstScheme" "GstScheme", ADD COLUMN "vendorGstin" TEXT, ADD COLUMN "interState" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "OrderItem" ADD COLUMN "hsnCode" TEXT, ADD COLUMN "gstRateBps" INTEGER, ADD COLUMN "taxable" INTEGER, ADD COLUMN "tax" INTEGER;

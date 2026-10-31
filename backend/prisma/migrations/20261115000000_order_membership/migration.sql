-- Online orders paid partly from a shop membership. See docs/adr/0006-customer-trust-and-membership.md.
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "membershipId" TEXT,
ADD COLUMN     "membershipUsed" INTEGER NOT NULL DEFAULT 0;


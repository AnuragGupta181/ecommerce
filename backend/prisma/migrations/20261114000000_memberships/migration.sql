-- Shop memberships: plans, deposit and bonus ledger. See docs/adr/0006-customer-trust-and-membership.md.

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'CLOSED');

-- CreateEnum
CREATE TYPE "MembershipEntryType" AS ENUM ('JOIN', 'SPEND', 'RETURN', 'REFUND', 'EXPIRE');

-- AlterEnum
ALTER TYPE "PaymentMode" ADD VALUE 'MEMBERSHIP';

-- CreateTable
CREATE TABLE "MembershipPlan" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "deposit" INTEGER NOT NULL,
    "bonus" INTEGER NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 365,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembershipPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "depositBalance" INTEGER NOT NULL,
    "bonusBalance" INTEGER NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipEntry" (
    "id" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "type" "MembershipEntryType" NOT NULL,
    "depositDelta" INTEGER NOT NULL,
    "bonusDelta" INTEGER NOT NULL,
    "depositAfter" INTEGER NOT NULL,
    "bonusAfter" INTEGER NOT NULL,
    "mode" "PaymentMode",
    "reference" TEXT,
    "branchId" TEXT,
    "series" TEXT,
    "counterSaleId" TEXT,
    "orderId" TEXT,
    "actorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MembershipEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MembershipPlan_vendorId_isActive_idx" ON "MembershipPlan"("vendorId", "isActive");

-- CreateIndex
CREATE INDEX "Membership_vendorId_phone_idx" ON "Membership"("vendorId", "phone");

-- CreateIndex
CREATE INDEX "Membership_vendorId_status_idx" ON "Membership"("vendorId", "status");

-- CreateIndex
CREATE INDEX "Membership_phone_idx" ON "Membership"("phone");

-- CreateIndex
CREATE INDEX "Membership_status_endsAt_idx" ON "Membership"("status", "endsAt");

-- CreateIndex
CREATE INDEX "MembershipEntry_membershipId_createdAt_idx" ON "MembershipEntry"("membershipId", "createdAt");

-- CreateIndex
CREATE INDEX "MembershipEntry_branchId_createdAt_idx" ON "MembershipEntry"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "MembershipEntry_counterSaleId_idx" ON "MembershipEntry"("counterSaleId");

-- CreateIndex
CREATE INDEX "MembershipEntry_orderId_idx" ON "MembershipEntry"("orderId");

-- AddForeignKey
ALTER TABLE "MembershipPlan" ADD CONSTRAINT "MembershipPlan_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MembershipPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipEntry" ADD CONSTRAINT "MembershipEntry_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;


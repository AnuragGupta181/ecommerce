-- Customer activity tags per shop and platform. See docs/adr/0006-customer-trust-and-membership.md.

-- CreateEnum
CREATE TYPE "CustomerActivity" AS ENUM ('NEW', 'DAILY', 'ACTIVE', 'OCCASIONAL', 'SLIPPING', 'LOST');

-- CreateTable
CREATE TABLE "CustomerStat" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "userId" TEXT,
    "phone" TEXT,
    "name" TEXT,
    "firstAt" TIMESTAMP(3) NOT NULL,
    "lastAt" TIMESTAMP(3) NOT NULL,
    "days30" INTEGER NOT NULL,
    "daysPrev30" INTEGER NOT NULL,
    "spend90" INTEGER NOT NULL,
    "visits90" INTEGER NOT NULL,
    "activity" "CustomerActivity" NOT NULL,
    "vip" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerStat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerStat_scope_activity_idx" ON "CustomerStat"("scope", "activity");

-- CreateIndex
CREATE INDEX "CustomerStat_scope_lastAt_idx" ON "CustomerStat"("scope", "lastAt");

-- CreateIndex
CREATE INDEX "CustomerStat_userId_idx" ON "CustomerStat"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerStat_scope_key_key" ON "CustomerStat"("scope", "key");


-- Coins at the counter (docs/adr/0005-counter-pos.md).
-- AlterTable
ALTER TABLE "CoinTransaction" ADD COLUMN     "counterSaleId" TEXT;

-- AlterTable
ALTER TABLE "CounterSale" ADD COLUMN     "coinsEarned" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "coinsUsed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "customerUserId" TEXT,
ADD COLUMN     "payoutId" TEXT;

-- AlterTable
ALTER TABLE "Payout" ADD COLUMN     "coinCredit" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "counterSaleCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "counterCoinDailyEarnCap" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "counterCoinMaxPerBill" INTEGER NOT NULL DEFAULT 200;

-- CreateTable
CREATE TABLE "PendingCoins" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "counterSaleId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "claimedById" TEXT,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingCoins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PendingCoins_phone_claimedAt_idx" ON "PendingCoins"("phone", "claimedAt");

-- CreateIndex
CREATE INDEX "PendingCoins_counterSaleId_idx" ON "PendingCoins"("counterSaleId");

-- CreateIndex
CREATE INDEX "CoinTransaction_counterSaleId_idx" ON "CoinTransaction"("counterSaleId");

-- CreateIndex
CREATE INDEX "CounterSale_vendorId_payoutId_idx" ON "CounterSale"("vendorId", "payoutId");

-- AddForeignKey
ALTER TABLE "CounterSale" ADD CONSTRAINT "CounterSale_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "Payout"("id") ON DELETE SET NULL ON UPDATE CASCADE;


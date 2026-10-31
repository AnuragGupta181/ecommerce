-- Generated search tags per product. See docs/adr/0007-smart-search-typesense-ai.md.
-- CreateEnum
CREATE TYPE "SearchTagStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "ProductSearchProfile" (
    "productId" TEXT NOT NULL,
    "tagsEn" TEXT[],
    "tagsHi" TEXT[],
    "tagsHinglish" TEXT[],
    "tagsLocal" TEXT[],
    "synonyms" TEXT[],
    "misspellings" TEXT[],
    "lockedBuckets" TEXT[],
    "status" "SearchTagStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sourceHash" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "generatedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductSearchProfile_pkey" PRIMARY KEY ("productId")
);

-- CreateIndex
CREATE INDEX "ProductSearchProfile_status_updatedAt_idx" ON "ProductSearchProfile"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "ProductSearchProfile" ADD CONSTRAINT "ProductSearchProfile_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing products start PENDING so `pnpm search:backfill` and the daily cron tag them.
INSERT INTO "ProductSearchProfile" ("productId", "tagsEn", "tagsHi", "tagsHinglish", "tagsLocal", "synonyms", "misspellings", "lockedBuckets", "updatedAt")
SELECT "id", '{}', '{}', '{}', '{}', '{}', '{}', '{}', CURRENT_TIMESTAMP FROM "Product";

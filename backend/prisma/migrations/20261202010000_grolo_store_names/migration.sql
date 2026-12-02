-- Customer-facing rebrand: Haat becomes GroLo. Only names that still carry the old default are
-- changed, so a store name an admin typed by hand stays. Slugs, cookies, headers and coupon or
-- referral codes are identifiers and keep "haat".
ALTER TABLE "Settings" ALTER COLUMN "storeName" SET DEFAULT 'GroLo';

UPDATE "Settings" SET "storeName" = 'GroLo' WHERE "storeName" = 'Haat';

UPDATE "Vendor" SET "shopName" = 'GroLo' WHERE "slug" = 'haat' AND "shopName" = 'Haat';
UPDATE "Vendor" SET "shopName" = 'GroLo Store' WHERE "slug" = 'haat' AND "shopName" = 'Haat Store';

UPDATE "Branch" SET "name" = 'GroLo' || substr("name", 5)
WHERE "name" LIKE 'Haat %' AND "vendorId" IN (SELECT "id" FROM "Vendor" WHERE "slug" = 'haat');

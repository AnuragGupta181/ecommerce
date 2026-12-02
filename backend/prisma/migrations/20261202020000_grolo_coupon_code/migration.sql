-- Rebrand of the welcome coupon: HAAT50 becomes GROLO50. Redemptions point at the coupon id, so
-- usage counts carry over. Past orders keep the code they were placed with, as a record.
UPDATE "Coupon" SET "code" = 'GROLO50', "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'HAAT50' AND NOT EXISTS (SELECT 1 FROM "Coupon" WHERE "code" = 'GROLO50');

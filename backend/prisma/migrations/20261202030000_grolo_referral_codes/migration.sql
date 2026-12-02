-- Rebrand of referral codes: HAAT4X8K becomes GROLO4X8K. The suffix stays, so codes remain
-- unique and people can recognise their own. The API maps a typed HAAT code onto the GROLO one
-- (normalizeReferralCode), so codes already shared keep working. Referrals link users by id.
UPDATE "User" SET "referralCode" = 'GROLO' || substr("referralCode", 5)
WHERE "referralCode" LIKE 'HAAT%'
  AND NOT EXISTS (SELECT 1 FROM "User" AS u WHERE u."referralCode" = 'GROLO' || substr("User"."referralCode", 5));

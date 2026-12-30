-- Real support contacts replace the placeholders on About, Help and the account page. Only untouched
-- placeholder values change; anything an admin set in Settings stays.
ALTER TABLE "Settings" ALTER COLUMN "supportEmail" SET DEFAULT 'support@groloindia.com';

UPDATE "Settings" SET "supportEmail" = 'support@groloindia.com' WHERE "supportEmail" IN ('support@grolo.local', 'support@haat.local');
UPDATE "Settings" SET "supportPhone" = '+919695459186' WHERE "supportPhone" = '+919800000000';

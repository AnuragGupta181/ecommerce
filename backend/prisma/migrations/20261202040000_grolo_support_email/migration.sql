-- Rebrand: the placeholder support address shown on About and Help becomes a GroLo one. Only the
-- untouched default changes; an address an admin set in Settings stays. Seeded test logins keep
-- their @haat.local inboxes (they are identifiers, see auth.service.ts).
ALTER TABLE "Settings" ALTER COLUMN "supportEmail" SET DEFAULT 'support@grolo.local';

UPDATE "Settings" SET "supportEmail" = 'support@grolo.local' WHERE "supportEmail" = 'support@haat.local';

import crypto from "node:crypto";
import type { Db } from "../../infra/db/prisma.js";

const CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/** Brand prefix of every referral code, e.g. GROLO4X8K. */
export const REFERRAL_PREFIX = "GROLO";
/** Codes handed out before the rebrand; migration 20261202030000 renamed them to GROLO. */
const LEGACY_PREFIX = "HAAT";

export function randomReferralSuffix(length = 4): string {
  let result = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    const byte = bytes[i] ?? 0;
    const char = CODE_CHARS[byte % CODE_CHARS.length] ?? "A";
    result += char;
  }
  return result;
}

export function generateCandidateReferralCode(): string {
  return `${REFERRAL_PREFIX}${randomReferralSuffix(4)}`;
}

export async function ensureUniqueReferralCode(db: Db): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateCandidateReferralCode();
    const existing = await db.user.findUnique({ where: { referralCode: candidate } });
    if (!existing) return candidate;
  }
  // Safe fallback if multiple collisions occur
  return `${REFERRAL_PREFIX}${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function normalizeReferralCode(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.length === 0) return undefined;
  // A HAAT code someone already shared still works: it now lives under the GROLO prefix.
  return trimmed.startsWith(LEGACY_PREFIX) ? REFERRAL_PREFIX + trimmed.slice(LEGACY_PREFIX.length) : trimmed;
}

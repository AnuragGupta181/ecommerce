import { prisma } from "../../infra/db/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { sendSignupCode } from "../../integrations/notify/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import { randomDigits, sha256 } from "../../shared/utils/crypto.js";
import { HOUR_MS, OTP_MAX_ATTEMPTS, OTP_MAX_PER_HOUR, OTP_RESEND_GAP_MS, OTP_TTL_MS } from "./otp-rules.js";

const wrongCode = () => new AppError("VALIDATION_ERROR", "Wrong or expired code", [{ path: "otp", message: "Wrong or expired code. Check the newest email or ask for a new code." }]);

/** Emails a sign-up code. Asking again within a minute sends nothing: the first code still works. */
export async function issueSignupCode(email: string) {
  const now = Date.now();
  const recent = await prisma.emailVerification.findMany({
    where: { email, createdAt: { gt: new Date(now - HOUR_MS) } },
    select: { createdAt: true },
    orderBy: { createdAt: "desc" },
    take: OTP_MAX_PER_HOUR,
  });
  if (recent[0] && now - recent[0].createdAt.getTime() < OTP_RESEND_GAP_MS) return;
  if (recent.length >= OTP_MAX_PER_HOUR) throw new AppError("RATE_LIMITED", "Too many codes for this email. Please try again in an hour.");

  const code = randomDigits(6);
  const row = await prisma.emailVerification.create({ data: { email, otpHash: sha256(code), expiresAt: new Date(now + OTP_TTL_MS) } });
  if (await sendSignupCode(email, code)) return;
  // The code never left, so it must not make the customer wait a minute before trying again.
  await prisma.emailVerification.delete({ where: { id: row.id } });
  throw AppError.serviceUnavailable("We couldn't send the code. Check the email address and try again.");
}

/** Checks the newest code. The attempt is counted before comparing, so parallel guesses cannot get extra tries. */
export async function checkSignupCode(email: string, code: string): Promise<string> {
  const latest = await prisma.emailVerification.findFirst({ where: { email, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  if (!latest) throw wrongCode();
  const { count } = await prisma.emailVerification.updateMany({ where: { id: latest.id, usedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
  if (count === 0 || latest.otpHash !== sha256(code)) throw wrongCode();
  return latest.id;
}

/** Spends the code in the transaction that creates the account, so it opens exactly one. */
export async function spendSignupCode(tx: Prisma.TransactionClient, id: string) {
  const { count } = await tx.emailVerification.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  if (count === 0) throw wrongCode();
}

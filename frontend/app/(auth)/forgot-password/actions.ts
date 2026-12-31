"use server";

import { runAction } from "@/lib/server/action";
import { publicApi } from "@/lib/server/api";
import { BOT_CHECK_FAILED, verifyTurnstile } from "@/lib/server/turnstile";

/** Always succeeds for a well-formed email, so the page cannot be used to probe which shops exist. */
export async function requestResetCode(email: string, botToken: string) {
  if (!(await verifyTurnstile(botToken, "reset"))) return { ok: false as const, message: BOT_CHECK_FAILED };
  return runAction(() => publicApi.post<null>("/auth/password/forgot", { email }));
}

export async function resetPassword(input: { email: string; otp: string; password: string }, botToken: string) {
  if (!(await verifyTurnstile(botToken, "reset"))) return { ok: false as const, message: BOT_CHECK_FAILED };
  return runAction(() => publicApi.post<null>("/auth/password/reset", input));
}

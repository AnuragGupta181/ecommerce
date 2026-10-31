"use server";

import { runAction } from "@/lib/server/action";
import { publicApi } from "@/lib/server/api";

/** Always succeeds for a well-formed email, so the page cannot be used to probe which shops exist. */
export async function requestResetCode(email: string) {
  return runAction(() => publicApi.post<null>("/auth/password/forgot", { email }));
}

export async function resetPassword(input: { email: string; otp: string; password: string }) {
  return runAction(() => publicApi.post<null>("/auth/password/reset", input));
}

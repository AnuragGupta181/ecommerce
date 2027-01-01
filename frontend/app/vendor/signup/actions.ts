"use server";

import type { BranchInput, GstScheme } from "@/lib/marketplace-types";
import { runAction } from "@/lib/server/action";
import { publicApi } from "@/lib/server/api";
import { BOT_CHECK_FAILED, verifyTurnstile } from "@/lib/server/turnstile";

export type SignupInput = {
  owner: { name: string; email: string; phone: string; password: string };
  shop: { shopName: string; phone: string; email: string; address: string; description: string; gstScheme: GstScheme; gstin: string | null; pan: string | null; gstEnrolmentNo: string | null; idProofType: string | null; idProofNumber: string | null };
  branch: BranchInput;
};

/** Public: the shop starts PENDING and the owner can sign in to set up stock while GroLo reviews it. */
export async function signupVendor(input: SignupInput, botToken: string) {
  if (!(await verifyTurnstile(botToken, "signup"))) return { ok: false as const, message: BOT_CHECK_FAILED };
  return runAction(() => publicApi.post<{ vendor: { id: string; status: string } }>("/vendors/signup", input));
}

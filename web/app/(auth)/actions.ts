"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError, fieldErrors, toApiError } from "@/lib/api-error";
import { safeNext } from "@/lib/auth/routes";
import { API_URL, REFRESH_COOKIE, clearSession, revokeRefreshToken, writeSession } from "@/lib/auth/session";
import { contextHeaders, shopperIp } from "@/lib/server/backend";
import { TURNSTILE_FIELD, verifyTurnstile, type TurnstileAction } from "@/lib/server/turnstile";
import type { Session } from "@/lib/types";

export type FormState = { ok: boolean; message?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** Auth calls carry the shopper's IP so the backend's login limiter counts them, not this server. */
async function authPost<T>(path: string, body: unknown): Promise<T> {
  const ip = shopperIp(await headers());
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...contextHeaders({ ip }) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "We can't reach the market right now. Please try again.");
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, json);
  return (json as { data: T }).data;
}

const BOT_CHECK_FAILED = "Please complete the security check and try again.";

/** Cloudflare Turnstile gate: bots are turned away here, before they reach the backend. */
async function passedBotCheck(form: FormData, action: TurnstileAction): Promise<boolean> {
  return verifyTurnstile(form.get(TURNSTILE_FIELD), action, shopperIp(await headers()));
}

function failed(error: unknown, values?: Record<string, string>): FormState {
  if (error instanceof ApiError) return { ok: false, message: error.message, fieldErrors: fieldErrors(error), values };
  return { ok: false, message: "Something went wrong. Please try again.", values };
}

/** Tokens go straight into httpOnly cookies; the browser never sees them. */
async function startSession(session: Session): Promise<FormState | null> {
  if (session.user.role !== "CUSTOMER") {
    await revokeRefreshToken(session.refreshToken);
    return { ok: false, message: "This account belongs to a shop or admin. Please use the GroLo portal to sign in." };
  }
  writeSession(await cookies(), session);
  return null;
}

export async function login(_previous: FormState, form: FormData): Promise<FormState> {
  const identifier = text(form, "identifier");
  const values = { identifier };
  if (!(await passedBotCheck(form, "login"))) return { ok: false, message: BOT_CHECK_FAILED, values };
  let session: Session;
  try {
    session = await authPost<Session>("/auth/login", { identifier, password: String(form.get("password") ?? "") });
  } catch (error) {
    return failed(error, values);
  }
  const refused = await startSession(session);
  if (refused) return { ...refused, values };
  redirect(safeNext(text(form, "next")));
}

const signupValues = (form: FormData) => ({ name: text(form, "name"), email: text(form, "email"), phone: text(form, "phone"), referralCode: text(form, "referralCode") });

const signupBody = (form: FormData) => {
  const values = signupValues(form);
  return { ...values, referralCode: values.referralCode || undefined, password: String(form.get("password") ?? "") };
};

/** Step 1 of sign-up: the backend checks every field, then emails a code to prove the address. */
export async function requestSignupCode(form: FormData): Promise<FormState> {
  const values = signupValues(form);
  if (!(await passedBotCheck(form, "signup"))) return { ok: false, message: BOT_CHECK_FAILED, values };
  try {
    await authPost("/auth/register/code", signupBody(form));
  } catch (error) {
    return failed(error, values);
  }
  return { ok: true, message: `We emailed a 6-digit code to ${values.email}.`, values };
}

/** Step 2: with the right code the account is created and signed in. */
export async function register(_previous: FormState, form: FormData): Promise<FormState> {
  const values = signupValues(form);
  if (!(await passedBotCheck(form, "signup"))) return { ok: false, message: BOT_CHECK_FAILED, values };
  let session: Session;
  try {
    session = await authPost<Session>("/auth/register", { ...signupBody(form), otp: text(form, "otp") });
  } catch (error) {
    return failed(error, values);
  }
  const refused = await startSession(session);
  if (refused) return { ...refused, values };
  redirect(safeNext(text(form, "next")));
}

export async function requestResetCode(_previous: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  if (!(await passedBotCheck(form, "reset_request"))) return { ok: false, message: BOT_CHECK_FAILED, values: { email } };
  try {
    await authPost("/auth/password/forgot", { email });
  } catch (error) {
    return failed(error, { email });
  }
  // Same answer whether or not the email exists, so this can't be used to find accounts.
  return { ok: true, message: "If that email has an account, a 6-digit code is on its way.", values: { email } };
}

export async function resetPassword(_previous: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email"), otp: text(form, "otp") };
  if (!(await passedBotCheck(form, "reset_confirm"))) return { ok: false, message: BOT_CHECK_FAILED, values };
  try {
    await authPost("/auth/password/reset", { ...values, password: String(form.get("password") ?? "") });
  } catch (error) {
    return failed(error, values);
  }
  redirect("/login?reset=1");
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  if (refresh) await revokeRefreshToken(refresh);
  clearSession(jar);
  redirect("/");
}

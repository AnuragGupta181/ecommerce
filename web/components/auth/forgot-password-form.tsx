"use client";

import { useActionState } from "react";
import { requestResetCode, resetPassword, type FormState } from "@/app/(auth)/actions";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";

/** Two steps, like the app: ask for a code, then set a new password with it. */
export function ForgotPasswordForm() {
  const [sent, request, requesting] = useActionState<FormState, FormData>(requestResetCode, { ok: false });
  const [reset, submitReset, resetting] = useActionState<FormState, FormData>(resetPassword, { ok: false });

  if (!sent.ok) {
    return (
      <form action={request} className="space-y-4">
        <FormMessage ok={false} message={sent.message} />
        <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={sent.values?.email} error={sent.fieldErrors?.email} />
        <TurnstileWidget action="reset_request" resetKey={sent} />
        <SubmitButton pending={requesting} pendingLabel="Sending code…">
          Send reset code
        </SubmitButton>
      </form>
    );
  }

  const errors = reset.fieldErrors ?? {};
  return (
    <form action={submitReset} className="space-y-4">
      <FormMessage ok={!reset.message} message={reset.message ?? sent.message} />
      <input type="hidden" name="email" value={sent.values?.email ?? ""} />
      <Field
        label="6-digit code"
        name="otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        pattern="\d{6}"
        maxLength={6}
        defaultValue={reset.values?.otp}
        error={errors.otp}
      />
      <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters, with a letter and a number." error={errors.password} />
      <TurnstileWidget action="reset_confirm" resetKey={reset} />
      <SubmitButton pending={resetting} pendingLabel="Saving…">
        Set new password
      </SubmitButton>
    </form>
  );
}

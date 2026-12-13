"use client";

import { useActionState } from "react";
import { register, type FormState } from "@/app/(auth)/actions";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";

export function SignupForm({ next, referralCode }: { next: string; referralCode?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(register, { ok: false });
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <FormMessage ok={state.ok} message={state.message} />
      <Field label="Full name" name="name" autoComplete="name" required minLength={2} maxLength={80} defaultValue={state.values?.name} error={errors.name} />
      <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={errors.email} />
      <Field
        label="Phone"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        pattern="^(\+?\d{1,3}[\- ]?)?\d{10}$"
        hint="10-digit mobile number. Riders call this number."
        defaultValue={state.values?.phone}
        error={errors.phone}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={72}
        hint="At least 8 characters, with a letter and a number."
        error={errors.password}
      />
      <Field label="Referral code (optional)" name="referralCode" autoComplete="off" defaultValue={state.values?.referralCode ?? referralCode} error={errors.referralCode} />
      <TurnstileWidget action="signup" resetKey={state} />
      <SubmitButton pending={pending} pendingLabel="Creating your account…">
        Create account
      </SubmitButton>
    </form>
  );
}

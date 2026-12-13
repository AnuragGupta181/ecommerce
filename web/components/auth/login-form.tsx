"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type FormState } from "@/app/(auth)/actions";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(login, { ok: false });

  return (
    <form action={action} className="space-y-4" noValidate={false}>
      <input type="hidden" name="next" value={next} />
      {notice && !state.message && <FormMessage ok message={notice} />}
      <FormMessage ok={state.ok} message={state.message} />
      <Field
        label="Email or phone"
        name="identifier"
        autoComplete="username"
        required
        minLength={3}
        defaultValue={state.values?.identifier}
        error={state.fieldErrors?.identifier}
      />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required error={state.fieldErrors?.password} />
      <div className="flex justify-end">
        <Link href="/forgot-password" className="min-h-11 content-center rounded-lg px-1 text-sm font-semibold text-awning-deep hover:underline">
          Forgot password?
        </Link>
      </div>
      <TurnstileWidget action="login" resetKey={state} />
      <SubmitButton pending={pending} pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}

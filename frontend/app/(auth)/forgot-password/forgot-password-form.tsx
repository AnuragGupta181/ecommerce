"use client";

import Link from "next/link";
import { useState } from "react";
import { TurnstileWidget, useBotCheck } from "@/components/auth/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { useAction } from "@/lib/use-action";
import { requestResetCode, resetPassword } from "./actions";

type Step = "email" | "code" | "done";

export function ForgotPasswordForm() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const { pending, fieldErrors, run } = useAction();
  const botCheck = useBotCheck();

  function sendCode() {
    const botToken = botCheck.take();
    run(() => requestResetCode(email.trim(), botToken), {
      success: "If this email is registered, a code is on its way",
      onSuccess: () => setStep("code"),
    });
  }

  if (step === "done") {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-control bg-success-soft px-3 py-2.5 text-ink-900">Your password was changed. Sign in with the new one.</p>
        <Link href="/login" className="inline-flex h-10 items-center justify-center rounded-control bg-brand-500 px-4 font-semibold text-ink-900 hover:bg-brand-400">
          Sign in
        </Link>
      </div>
    );
  }

  if (step === "email") {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          sendCode();
        }}
      >
        <Field label="Account email" htmlFor="email" error={fieldErrors.email} hint="The email you signed up with. Shop owners: use the owner email.">
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus />
        </Field>
        <TurnstileWidget action="reset" {...botCheck.widget} />
        <Button type="submit" pending={pending} className="mt-2 w-full">
          Send code
        </Button>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (password !== confirm) return setMismatch(true);
        setMismatch(false);
        const botToken = botCheck.take();
        run(() => resetPassword({ email: email.trim(), otp: otp.trim(), password }, botToken), { onSuccess: () => setStep("done") });
      }}
    >
      <p className="text-ink-700">
        Enter the code we sent to <span className="font-semibold text-ink-900">{email}</span>. It works for 10 minutes.
      </p>
      {email.trim().toLowerCase().endsWith("@haat.local") ? (
        <p className="rounded-control bg-brand-50 px-3 py-2.5 text-ink-900">
          Test account: no email is sent. Use code <span className="font-mono font-bold">999999</span>.
        </p>
      ) : null}
      <Field label="6-digit code" htmlFor="otp" error={fieldErrors.otp}>
        <Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value)} required autoFocus />
      </Field>
      <Field label="New password" htmlFor="password" error={fieldErrors.password} hint="At least 8 characters, with a letter and a number.">
        <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={mismatch ? "The two passwords do not match" : undefined}>
        <PasswordInput id="confirm" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
      </Field>
      <TurnstileWidget action="reset" {...botCheck.widget} />
      <Button type="submit" pending={pending} className="mt-2 w-full">
        Change password
      </Button>
      <button type="button" onClick={sendCode} disabled={pending} className="text-center text-ink-500 underline underline-offset-2 hover:text-ink-900 disabled:opacity-50">
        Send a new code
      </button>
    </form>
  );
}

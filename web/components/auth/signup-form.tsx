"use client";

import { useActionState, useState } from "react";
import { register, requestSignupCode, type FormState } from "@/app/(auth)/actions";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";

const DETAIL_FIELDS = ["name", "email", "phone", "password", "referralCode"] as const;
type Details = Record<(typeof DETAIL_FIELDS)[number], string>;

/**
 * Two steps: the shopper's details, then the code we email them. The details (password included)
 * wait in this component's memory between the steps; the server never sends them back.
 */
export function SignupForm({ next, referralCode }: { next: string; referralCode?: string }) {
  // Kept together: the code step mounts as soon as this is set, before `sent` below has caught up.
  const [codeStep, setCodeStep] = useState<{ details: Details; sent: FormState } | null>(null);
  const [sent, sendCode, sending] = useActionState<FormState, FormData>(
    async (_previous, form) => {
      const result = await requestSignupCode(form);
      if (result.ok) {
        const details = Object.fromEntries(DETAIL_FIELDS.map((name) => [name, String(form.get(name) ?? "")])) as Details;
        setCodeStep({ details, sent: result });
      }
      return result;
    },
    { ok: false },
  );

  if (codeStep) return <CodeStep next={next} {...codeStep} onEdit={() => setCodeStep(null)} />;

  const errors = sent.fieldErrors ?? {};
  return (
    <form action={sendCode} className="space-y-4">
      {!sent.ok && <FormMessage ok={false} message={sent.message} />}
      {/* Paired fields keep the whole form on one laptop screen beside the hero doodle. */}
      <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
        <Field label="Full name" name="name" autoComplete="name" required minLength={2} maxLength={80} defaultValue={sent.values?.name} error={errors.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" required hint="We'll send a code here." defaultValue={sent.values?.email} error={errors.email} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
        <Field
          label="Phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          pattern="^(\+?\d{1,3}[\- ]?)?\d{10}$"
          hint="10-digit mobile number. Riders call this number."
          defaultValue={sent.values?.phone}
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
      </div>
      <Field label="Referral code (optional)" name="referralCode" autoComplete="off" defaultValue={sent.values?.referralCode ?? referralCode} error={errors.referralCode} />
      <TurnstileWidget action="signup" resetKey={sent} />
      <SubmitButton pending={sending} pendingLabel="Sending your code…">
        Continue
      </SubmitButton>
    </form>
  );
}

/** One form for both buttons, so the message and the security check always follow the last thing pressed. */
function CodeStep({ next, details, sent, onEdit }: { next: string; details: Details; sent: FormState; onEdit: () => void }) {
  const [state, submit, pending] = useActionState<FormState, FormData>(
    (previous, form) => (form.get("intent") === "resend" ? requestSignupCode(form) : register(previous, form)),
    sent,
  );
  const quietButton = "min-h-11 rounded-xl px-3 font-semibold text-awning underline-offset-4 hover:underline disabled:opacity-70";

  return (
    <form action={submit} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {DETAIL_FIELDS.map((name) => (
        <input key={name} type="hidden" name={name} value={details[name]} />
      ))}
      <FormMessage ok={state.ok} message={state.message} />
      <Field
        label="6-digit code"
        name="otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        autoFocus
        pattern="\d{6}"
        maxLength={6}
        hint="It can take a minute. Check your spam folder too."
        error={state.fieldErrors?.otp}
      />
      <TurnstileWidget action="signup" resetKey={state} />
      <SubmitButton pending={pending} pendingLabel="One moment…">
        Create account
      </SubmitButton>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" onClick={onEdit} disabled={pending} className={quietButton}>
          Change my details
        </button>
        <button type="submit" name="intent" value="resend" formNoValidate disabled={pending} className={quietButton}>
          Send a new code
        </button>
      </div>
    </form>
  );
}

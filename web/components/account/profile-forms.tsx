"use client";

import { Share2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Field, FormMessage } from "@/components/ui/form";
import { useChangePassword, useMe, useReferralSummary, useUpdateProfile } from "@/hooks/use-account";
import { errorMessage, fieldErrors } from "@/lib/api-error";
import type { User } from "@/lib/types";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="mb-3 font-display text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Referral({ fallbackCode }: { fallbackCode?: string | null }) {
  const referrals = useReferralSummary();
  const code = referrals.data?.referralCode ?? fallbackCode;
  // Signup rejects codes while referrals are off, so don't invite friends to use one.
  if (!code || !referrals.data?.enabled) return null;
  const refereeBonus = referrals.data?.refereeBonus ?? 25;
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/signup?ref=${encodeURIComponent(code)}`;
  const message = `Shop on GroLo! Use my referral code ${code} when you sign up to get ₹${refereeBonus} in coins.`;

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "GroLo", text: message, url });
      else {
        await navigator.clipboard.writeText(`${message} ${url}`);
        toast.success("Invite copied");
      }
    } catch {
      // Share sheet closed.
    }
  };

  return (
    <Card title="Refer & earn">
      <p className="text-ink-soft">
        Share your code with friends. When they sign up and their first order is delivered, you earn ₹{referrals.data?.referrerBonus ?? 50} in coins and they get ₹{refereeBonus}.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="rounded-xl border border-line bg-cream px-4 py-2 font-display text-xl font-bold tracking-[0.2em] text-awning-deep">{code}</span>
        <button type="button" onClick={share} className="flex min-h-11 items-center gap-2 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream">
          <Share2 aria-hidden className="size-4" /> Share invite
        </button>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
        <div>
          <dt className="text-sm text-muted">Friends joined</dt>
          <dd className="font-display text-xl font-bold">{referrals.data?.completedCount ?? 0}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Coins earned</dt>
          <dd className="font-display text-xl font-bold">{referrals.data?.totalCoinsEarned ?? 0}</dd>
        </div>
      </dl>
    </Card>
  );
}

function Details({ user }: { user: User }) {
  const update = useUpdateProfile();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const errors = fieldErrors(update.error);
  const save = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({ name: name.trim(), phone: phone.trim() || undefined }, { onSuccess: () => toast.success("Profile saved") });
  };
  return (
    <Card title="Details">
      <form onSubmit={save} className="space-y-4" noValidate>
        <FormMessage ok={false} message={update.error && Object.keys(errors).length === 0 ? errorMessage(update.error) : undefined} />
        <Field label="Full name" name="profile-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Field label="Email" name="profile-email" value={user.email} readOnly hint="Email can't be changed" />
        <Field label="Phone" name="profile-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} />
        <button type="submit" disabled={update.isPending} aria-busy={update.isPending} className="min-h-12 rounded-xl bg-awning-deep px-6 font-semibold text-awning-ink hover:bg-awning disabled:opacity-60">
          {update.isPending ? "Saving…" : "Save"}
        </button>
      </form>
    </Card>
  );
}

function Password() {
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const errors = fieldErrors(change.error);
  const save = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          setCurrent("");
          setNext("");
          toast.success("Password updated");
        },
      },
    );
  };
  return (
    <Card title="Change password">
      <form onSubmit={save} className="space-y-4" noValidate>
        <FormMessage ok={false} message={change.error && Object.keys(errors).length === 0 ? errorMessage(change.error) : undefined} />
        <Field label="Current password" name="current-password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.currentPassword} />
        <Field label="New password" name="new-password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} hint="At least 8 characters, with a letter and a number." error={errors.newPassword} />
        <button type="submit" disabled={!current || next.length < 8 || change.isPending} aria-busy={change.isPending} className="min-h-12 rounded-xl border border-awning px-6 font-semibold text-awning-deep hover:bg-cream disabled:opacity-50">
          {change.isPending ? "Updating…" : "Update password"}
        </button>
      </form>
    </Card>
  );
}

export function ProfileForms() {
  const me = useMe();
  if (!me.data) return <div role="status" aria-busy="true" aria-label="Loading profile" className="h-96 animate-pulse rounded-xl bg-cream" />;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
      <div className="space-y-4">
        <Details user={me.data} />
        <Password />
      </div>
      <Referral fallbackCode={me.data.referralCode} />
    </div>
  );
}

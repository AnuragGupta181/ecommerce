import type { Metadata } from "next";
import Link from "next/link";
import { ProduceBackdrop } from "@/components/layout/produce-backdrop";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-canvas p-6">
      <ProduceBackdrop />
      <div className="relative w-full max-w-sm rounded-card border border-line bg-surface p-8">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-500 text-lg font-extrabold text-ink-900">H</span>
          <div>
            <p className="text-lg leading-tight font-bold">Reset password</p>
            <p className="text-xs text-ink-500">We email you a 6-digit code</p>
          </div>
        </div>
        <ForgotPasswordForm />
        <p className="mt-6 border-t border-line pt-4 text-center text-ink-500">
          <Link href="/login" className="font-semibold text-ink-900 underline decoration-brand-500 decoration-2 underline-offset-2">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

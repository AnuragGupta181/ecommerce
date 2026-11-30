import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { ProduceBackdrop } from "@/components/layout/produce-backdrop";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-canvas p-6">
      <ProduceBackdrop />
      <div className="relative w-full max-w-sm rounded-card border border-line bg-surface p-8">
        <div className="mb-8">
          <Logo className="h-12 w-auto" />
          <p className="mt-3 text-lg leading-tight font-bold">Partner portal</p>
          <p className="text-xs text-ink-500">Admins and shop owners sign in here</p>
        </div>
        {/* The form reads ?next and ?expired, which only exist at request time. */}
        <Suspense>
          <LoginForm />
        </Suspense>
        <p className="mt-6 border-t border-line pt-4 text-center text-ink-500">
          Own a shop?{" "}
          <Link href="/vendor/signup" className="font-semibold text-ink-900 underline decoration-brand-500 decoration-2 underline-offset-2">
            Sell on GroLo
          </Link>
        </p>
      </div>
    </main>
  );
}

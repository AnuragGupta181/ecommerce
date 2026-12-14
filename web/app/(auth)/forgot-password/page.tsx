import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: true } };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Reset your password"
      doodle="forgotPassword"
      doodleOnMobile
      subtitle="We'll email you a 6-digit code."
      footer={
        <Link href="/login" className="inline-block min-h-11 content-center font-semibold text-awning-deep hover:underline">
          Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";
import { safeNext } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Create account", robots: { index: false, follow: true } };

async function SignupBody({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const referral = typeof params.ref === "string" ? params.ref.slice(0, 32) : undefined;
  return (
    <AuthCard
      title="Join the market"
      doodle="signup"
      subtitle="One account for the app and the website."
      footer={
        <>
          Already have an account?{" "}
          <Link href={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} className="inline-block min-h-11 content-center font-semibold text-awning-deep hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm next={next} referralCode={referral} />
    </AuthCard>
  );
}

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <Suspense>
      <SignupBody searchParams={searchParams} />
    </Suspense>
  );
}

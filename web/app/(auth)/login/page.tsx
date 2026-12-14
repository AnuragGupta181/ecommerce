import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { safeNext } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: true } };

async function LoginBody({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const signupHref = next === "/" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`;
  return (
    <AuthCard
      title="Welcome back"
      doodle="login"
      subtitle={next === "/" ? "Sign in to fill your basket." : "Sign in and we'll pick up where you left off."}
      footer={
        <>
          New to GroLo?{" "}
          <Link href={signupHref} className="inline-block min-h-11 content-center font-semibold text-awning-deep hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm next={next} notice={params.reset === "1" ? "Password updated. Sign in with your new password." : undefined} />
    </AuthCard>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense>
      <LoginBody searchParams={searchParams} />
    </Suspense>
  );
}

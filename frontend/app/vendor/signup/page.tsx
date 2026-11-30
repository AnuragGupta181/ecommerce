import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { ProduceBackdrop } from "@/components/layout/produce-backdrop";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Sell on GroLo" };

export default function VendorSignupPage() {
  return (
    <main className="relative min-h-screen bg-canvas px-4 py-10">
      <ProduceBackdrop />
      <div className="relative mx-auto flex max-w-3xl flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Logo className="h-12 w-auto self-start" />
          <div>
            <h1 className="text-xl leading-tight font-bold">Sell on GroLo</h1>
            <p className="text-ink-500">Reach customers near your shop. You set your prices, stock and delivery charges.</p>
          </div>
        </div>
        <SignupForm />
      </div>
    </main>
  );
}

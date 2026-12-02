import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/support/parts";
import { TicketForm } from "@/components/support/ticket-form";

export const metadata: Metadata = { title: "Raise a ticket" };

export default function NewTicketPage() {
  return (
    <div className="space-y-4">
      <BackLink href="/tickets">Help &amp; support</BackLink>
      <h1 className="font-display text-xl font-bold text-ink">Raise a ticket</h1>
      <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading form" className="h-96 animate-pulse rounded-xl bg-cream" />}>
        <TicketForm />
      </Suspense>
    </div>
  );
}

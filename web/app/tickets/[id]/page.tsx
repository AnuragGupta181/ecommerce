import type { Metadata } from "next";
import { Suspense } from "react";
import { TicketThread } from "@/components/support/ticket-thread";

export const metadata: Metadata = { title: "Ticket" };

async function Body({ params }: { params: PageProps<"/tickets/[id]">["params"] }) {
  const { id } = await params;
  return <TicketThread id={id} />;
}

export default function TicketPage({ params }: PageProps<"/tickets/[id]">) {
  return (
    <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading ticket" className="h-96 animate-pulse rounded-xl bg-cream" />}>
      <Body params={params} />
    </Suspense>
  );
}

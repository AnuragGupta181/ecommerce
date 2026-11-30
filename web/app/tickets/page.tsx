import { LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TicketList, raiseTicketClass } from "@/components/support/ticket-list";

export const metadata: Metadata = { title: "Help & support" };

export default function TicketsPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">Help &amp; support</h1>
        <Link href="/tickets/new" className={raiseTicketClass}>
          <LifeBuoy aria-hidden className="size-5" /> New ticket
        </Link>
      </div>
      <Suspense>
        <TicketList />
      </Suspense>
    </div>
  );
}

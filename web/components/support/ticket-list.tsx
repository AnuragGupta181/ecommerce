"use client";

import { LifeBuoy } from "lucide-react";
import Link from "next/link";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { useTickets } from "@/hooks/use-support";
import { errorMessage } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { ticketHandler } from "@/lib/ticket-status";
import { ListSkeleton, TicketStatusBadge } from "./parts";

export const raiseTicketClass = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-awning-deep px-5 font-semibold text-awning-ink hover:bg-awning";

/** The app's Help & support screen: the shopper's tickets, newest activity first. */
export function TicketList() {
  const tickets = useTickets();

  if (tickets.isPending) return <ListSkeleton label="Loading tickets" />;
  if (tickets.isError) return <ErrorBoard title="Your tickets are out of reach" message={errorMessage(tickets.error)} action={null} />;
  if (tickets.data.length === 0) {
    return (
      <EmptyShelf title="No tickets" message="Problem with an order, a subscription or the website? Tell us and we'll sort it out.">
        <Link href="/tickets/new" className={raiseTicketClass}>
          <LifeBuoy aria-hidden className="size-5" /> Raise a ticket
        </Link>
      </EmptyShelf>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {tickets.data.map((ticket) => (
        <li key={ticket.id}>
          <Link href={`/tickets/${ticket.id}`} data-testid="ticket-card" className="block rounded-xl border border-line bg-surface p-4 hover:border-awning">
            <span className="flex items-start justify-between gap-2">
              <span className="line-clamp-2 font-semibold">{ticket.subject}</span>
              <TicketStatusBadge status={ticket.status} />
            </span>
            <span className="mt-1 block text-sm text-ink-soft">
              {ticket.number} · {ticketHandler(ticket)}
              {ticket.order ? ` · #${ticket.order.orderNumber}` : ""} · {formatDateTime(ticket.lastMessageAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

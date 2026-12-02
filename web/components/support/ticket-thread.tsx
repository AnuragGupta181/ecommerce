"use client";

import Link from "next/link";
import { toast } from "sonner";
import { ErrorBoard } from "@/components/ui/error-board";
import { useCloseTicket, useReplyTicket, useTicket } from "@/hooks/use-support";
import { errorMessage } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { TICKET_AUTHOR, ticketHandledBy } from "@/lib/ticket-status";
import { BackLink, Bubble, Composer, TicketStatusBadge } from "./parts";

/** The app's ticket screen: the thread with the shop or GroLo, a reply box, and close. Polls while open. */
export function TicketThread({ id }: { id: string }) {
  const ticket = useTicket(id);
  const reply = useReplyTicket(id);
  const close = useCloseTicket(id);

  if (ticket.isPending) return <div role="status" aria-busy="true" aria-label="Loading ticket" className="h-96 animate-pulse rounded-xl bg-cream" />;
  if (ticket.isError) return <ErrorBoard title="We couldn't find that ticket" message={errorMessage(ticket.error)} action={{ href: "/tickets", label: "Your tickets" }} />;

  const t = ticket.data;
  const closed = t.status === "CLOSED";

  return (
    <div className="space-y-3">
      <BackLink href="/tickets">Help &amp; support</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted">{t.number}</p>
          <h1 className="font-display text-xl font-bold text-ink break-words">{t.subject}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-ink-soft">
            <TicketStatusBadge status={t.status} />
            <span>{ticketHandledBy(t)}</span>
            {/* The customer's ticket detail carries only the order id (no number), unlike the list. */}
            {t.orderId && (
              <Link href={`/orders/${t.orderId}`} className="font-semibold text-awning-deep underline">
                {t.order ? `Order #${t.order.orderNumber}` : "View the order"}
              </Link>
            )}
          </p>
        </div>
        {!closed && (
          <button
            type="button"
            disabled={close.isPending}
            aria-busy={close.isPending}
            onClick={() => close.mutate(undefined, { onSuccess: () => toast.success("Ticket closed"), onError: (error) => toast.error("Couldn't close the ticket", { description: errorMessage(error) }) })}
            className="inline-flex min-h-11 items-center rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream disabled:opacity-60"
          >
            {close.isPending ? "Closing…" : "Close ticket"}
          </button>
        )}
      </div>

      <section aria-label="Ticket conversation" className="overflow-hidden rounded-xl border border-line bg-surface">
        <div role="log" aria-label="Ticket messages" className="p-3">
          <ul className="flex flex-col gap-2">
            {t.messages.map((message) => (
              <Bubble key={message.id} side={message.mine ? "mine" : message.authorRole === "SYSTEM" ? "system" : "theirs"} author={TICKET_AUTHOR[message.authorRole]} time={formatDateTime(message.createdAt)}>
                {message.body}
              </Bubble>
            ))}
          </ul>
        </div>
        {closed ? (
          <p className="border-t border-line bg-page p-4 text-center text-ink-soft">
            This ticket is closed.{" "}
            <Link href="/tickets/new" className="font-semibold text-awning-deep underline">
              Raise a new one
            </Link>{" "}
            if you still need help.
          </p>
        ) : (
          <Composer
            label="Write a reply"
            placeholder="Write a reply"
            maxLength={4000}
            sending={reply.isPending}
            onSend={(body, clear) => reply.mutate(body, { onSuccess: clear, onError: (error) => toast.error("Couldn't send", { description: errorMessage(error) }) })}
          />
        )}
      </section>
    </div>
  );
}

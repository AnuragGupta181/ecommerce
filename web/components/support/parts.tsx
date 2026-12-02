"use client";

import { ArrowLeft, Send } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { TICKET_STATUS, type TicketTone } from "@/lib/ticket-status";
import type { TicketStatus } from "@/lib/types";

const TONE: Record<TicketTone, string> = {
  waiting: "bg-cream text-awning-deep",
  moving: "bg-awning text-awning-ink",
  good: "bg-cream text-leaf",
  done: "bg-page text-muted",
};

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const { label, tone } = TICKET_STATUS[status];
  return <span className={`inline-block shrink-0 rounded-full px-3 py-0.5 text-sm font-semibold ${TONE[tone]}`}>{label}</span>;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 font-semibold text-awning-deep hover:underline">
      <ArrowLeft aria-hidden className="size-4" /> {children}
    </Link>
  );
}

export type BubbleSide = "mine" | "theirs" | "system";

const BUBBLE: Record<BubbleSide, string> = {
  mine: "ml-auto border-awning bg-awning text-awning-ink",
  theirs: "mr-auto border-line bg-cream text-ink",
  system: "mx-auto border-dashed border-line bg-page text-ink-soft",
};

/** One message. The author is spelt out for screen readers, since sides are only visual. */
export function Bubble({ side, author, time, children }: { side: BubbleSide; author: string; time: string; children: ReactNode }) {
  return (
    <li className={`w-fit max-w-[85%] rounded-xl border px-3 py-2 ${BUBBLE[side]}`}>
      <p className={`text-xs font-semibold ${side === "mine" ? "text-awning-ink" : "text-ink-soft"}`}>{author}</p>
      <div className="text-sm break-words whitespace-pre-line">{children}</div>
      <p className={`mt-1 text-xs ${side === "mine" ? "text-awning-ink" : "text-muted"}`}>{time}</p>
    </li>
  );
}

/**
 * The message box under a thread. Enter sends and Shift+Enter starts a new line, like most chat
 * apps on a keyboard; the text stays put if sending fails so nothing typed is lost.
 */
export function Composer({ label, placeholder, sending, maxLength, onSend }: { label: string; placeholder: string; sending: boolean; maxLength: number; onSend: (body: string, clear: () => void) => void }) {
  const [body, setBody] = useState("");
  const ready = body.trim().length > 0 && !sending;
  const submit = () => {
    if (ready) onSend(body.trim(), () => setBody(""));
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex items-end gap-2 border-t border-line bg-surface p-3"
    >
      <label htmlFor="composer" className="sr-only">
        {label}
      </label>
      <textarea
        id="composer"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }}
        rows={2}
        maxLength={maxLength}
        placeholder={placeholder}
        className="max-h-40 min-h-12 flex-1 resize-y rounded-xl border border-line bg-page px-3 py-2 placeholder:text-muted focus:border-awning"
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={!ready}
        aria-busy={sending}
        className="grid size-12 shrink-0 place-items-center rounded-full bg-awning-deep text-awning-ink hover:bg-awning disabled:opacity-60"
      >
        <Send aria-hidden className="size-5" />
      </button>
    </form>
  );
}

export function ListSkeleton({ label }: { label: string }) {
  return <div role="status" aria-busy="true" aria-label={label} className="h-64 animate-pulse rounded-xl bg-cream" />;
}

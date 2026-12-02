"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { ErrorBoard } from "@/components/ui/error-board";
import { useChatThread, useConversations } from "@/hooks/use-support";
import { errorMessage } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import type { ChatMessage } from "@/lib/types";
import { BackLink, Bubble, Composer, type BubbleSide } from "./parts";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

function side(message: ChatMessage): BubbleSide {
  if (message.senderRole === "SYSTEM") return "system";
  return message.mine ? "mine" : "theirs";
}

/**
 * The app's chat screen. It polls every few seconds while the tab is visible (no sockets), and
 * the list is a log region so a screen reader announces the shop's replies as they arrive.
 */
export function ChatThread({ id }: { id: string }) {
  const thread = useChatThread(id);
  const conversations = useConversations();
  // Opened from an order: each message carries the order so the shop sees which one.
  const rawOrderId = useSearchParams().get("orderId");
  const orderId = rawOrderId && ID.test(rawOrderId) ? rawOrderId : undefined;
  const shopName = conversations.data?.find((conversation) => conversation.id === id)?.vendor.shopName ?? "Shop";
  const scroller = useRef<HTMLDivElement>(null);
  const count = thread.messages.length;

  useEffect(() => {
    const box = scroller.current;
    if (box && count) box.scrollTo({ top: box.scrollHeight });
  }, [count]);

  return (
    <div className="space-y-3">
      <BackLink href="/chat">Messages</BackLink>
      <h1 className="font-display text-xl font-bold text-ink">{shopName}</h1>
      <section aria-label={`Conversation with ${shopName}`} className="overflow-hidden rounded-xl border border-line bg-surface">
        {thread.isPending ? (
          <div role="status" aria-busy="true" aria-label="Loading conversation" className="h-[55vh] animate-pulse bg-cream" />
        ) : thread.error && !count ? (
          <div className="p-3">
            <ErrorBoard title="This conversation is out of reach" message={errorMessage(thread.error)} action={{ href: "/chat", label: "All messages" }} />
          </div>
        ) : (
          // Focusable so keyboard users can scroll the history; the log is always there so the first reply is announced too.
          <div ref={scroller} tabIndex={0} role="log" aria-label={`Messages with ${shopName}`} className="h-[55vh] min-h-72 overflow-y-auto p-3">
            {count === 0 ? (
              <p className="text-ink-soft">Say hello. The shop usually replies within a few minutes during opening hours.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {thread.messages.map((message) => (
                  <Bubble key={message.id} side={side(message)} author={message.senderRole === "SYSTEM" ? "Update" : message.mine ? "You" : shopName} time={formatDateTime(message.createdAt)}>
                    {message.body}
                    {message.order && (
                      <Link href={`/orders/${message.order.id}`} className="mt-1 block text-sm font-semibold text-awning-deep underline">
                        Order #{message.order.orderNumber}
                      </Link>
                    )}
                  </Bubble>
                ))}
              </ul>
            )}
          </div>
        )}
        {orderId && <p className="border-t border-line bg-page px-3 py-2 text-sm text-ink-soft">Your messages are linked to this order, so the shop knows which one you mean.</p>}
        <Composer
          label={`Message ${shopName}`}
          placeholder="Message the shop"
          maxLength={2000}
          sending={thread.send.isPending}
          onSend={(body, clear) => thread.send.mutate({ body, orderId }, { onSuccess: clear, onError: (error) => toast.error("Couldn't send", { description: errorMessage(error) }) })}
        />
      </section>
    </div>
  );
}

"use client";

import { MessageCircle, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { useConversations } from "@/hooks/use-support";
import { errorMessage } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { ListSkeleton } from "./parts";

/** The app's Messages screen: one row per shop, newest first, with the unread count. */
export function ConversationList() {
  const conversations = useConversations();

  if (conversations.isPending) return <ListSkeleton label="Loading messages" />;
  if (conversations.isError) return <ErrorBoard title="Your messages are out of reach" message={errorMessage(conversations.error)} action={null} />;
  if (conversations.data.length === 0) {
    return (
      <EmptyShelf title="No messages" message="Message a shop from its page or from an order.">
        <Link href="/orders" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-awning-deep px-5 font-semibold text-awning-ink hover:bg-awning">
          <MessageCircle aria-hidden className="size-5" /> Your orders
        </Link>
      </EmptyShelf>
    );
  }

  return (
    <ul className="space-y-2">
      {conversations.data.map((conversation) => (
        <li key={conversation.id}>
          <Link href={`/chat/${conversation.id}`} data-testid="conversation" className="flex min-h-16 items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-awning">
            <span aria-hidden className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-cream text-awning-deep">
              {conversation.vendor.logoUrl ? <Image src={conversation.vendor.logoUrl} alt="" fill sizes="44px" className="object-cover" /> : <Store className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{conversation.vendor.shopName}</span>
              <span className="block truncate text-sm text-ink-soft">{conversation.lastMessage ?? "No messages yet"}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              {conversation.lastMessage && <span className="text-xs text-muted">{formatDateTime(conversation.lastMessageAt)}</span>}
              {conversation.unread > 0 && (
                <span className="grid min-w-6 place-items-center rounded-full bg-awning-deep px-1.5 text-sm font-bold text-awning-ink">
                  {conversation.unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

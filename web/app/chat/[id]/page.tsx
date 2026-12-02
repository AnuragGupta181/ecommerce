import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatThread } from "@/components/support/chat-thread";

export const metadata: Metadata = { title: "Chat with the shop" };

async function Body({ params }: { params: PageProps<"/chat/[id]">["params"] }) {
  const { id } = await params;
  return <ChatThread id={id} />;
}

export default function ChatPage({ params }: PageProps<"/chat/[id]">) {
  return (
    <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading conversation" className="h-96 animate-pulse rounded-xl bg-cream" />}>
      <Body params={params} />
    </Suspense>
  );
}

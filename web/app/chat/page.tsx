import type { Metadata } from "next";
import { Suspense } from "react";
import { ConversationList } from "@/components/support/conversation-list";

export const metadata: Metadata = { title: "Messages" };

export default function ChatsPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink">Messages</h1>
      <Suspense>
        <ConversationList />
      </Suspense>
    </div>
  );
}

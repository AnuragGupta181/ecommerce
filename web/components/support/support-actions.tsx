"use client";

import { LifeBuoy, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useOpenChat } from "@/hooks/use-support";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { errorMessage } from "@/lib/api-error";

export const supportButtonClass = "inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-wood-dark px-4 font-semibold text-wood-dark hover:bg-cream disabled:opacity-60";

/**
 * Opens (or finds) the chat with a shop. Guests sign in first and the chat opens when they come
 * back (`chat` intent). From an order, the order rides along so each message is linked to it.
 * Reads the session and the URL, so it must render inside <Suspense>.
 */
export function MessageShopButton({ vendorId, orderId, className = supportButtonClass }: { vendorId: string; orderId?: string; className?: string }) {
  const { guard } = useRequireAuth();
  const openChat = useOpenChat();
  const router = useRouter();

  return (
    <button
      type="button"
      disabled={openChat.isPending}
      aria-busy={openChat.isPending}
      onClick={() =>
        guard(
          () =>
            openChat.mutate(vendorId, {
              onSuccess: (conversation) => router.push(orderId ? `/chat/${conversation.id}?orderId=${encodeURIComponent(orderId)}` : `/chat/${conversation.id}`),
              onError: (error) => toast.error("Couldn't open chat", { description: errorMessage(error) }),
            }),
          { kind: "chat", vendorId },
        )
      }
      className={className}
    >
      <MessageCircle aria-hidden className="size-4" /> {openChat.isPending ? "Opening chat…" : "Message shop"}
    </button>
  );
}

/** "Report a problem" is a plain link: /tickets is signed-in only, so guests go through login and land on the form. */
export function ReportProblemLink({ href, className = supportButtonClass }: { href: string; className?: string }) {
  return (
    <Link href={href} className={className}>
      <LifeBuoy aria-hidden className="size-4" /> Report a problem
    </Link>
  );
}

// The shop header sits on cream, so hover lifts to surface (like its "Call the shop" link).
const onCream = supportButtonClass.replace("hover:bg-cream", "hover:bg-surface");

/** Ready to mount on the shop page, under the shop's name next to "Call the shop". */
export function ShopSupportActions({ vendorId }: { vendorId: string }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <MessageShopButton vendorId={vendorId} className={onCream} />
      <ReportProblemLink href="/tickets/new?category=VENDOR_COMPLAINT" className={onCream} />
    </div>
  );
}

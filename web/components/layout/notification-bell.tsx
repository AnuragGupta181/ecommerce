"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useUnreadCount } from "@/hooks/use-account";

/**
 * Round bell at the top right, as in the app. Guests land on sign in (the proxy sends them back
 * here afterwards); a signed-in shopper sees a dot while anything is unread.
 */
export function NotificationBell({ signedIn }: { signedIn: boolean }) {
  const { data: unread = 0 } = useUnreadCount(signedIn);
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <Link
      href="/account/notifications"
      aria-label={label}
      className="relative grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-awning shadow-crate hover:bg-cream"
    >
      <Bell aria-hidden className="size-5" />
      {unread > 0 && <span aria-hidden className="absolute top-2 right-2.5 size-2.5 rounded-full border-2 border-surface bg-badge" />}
    </Link>
  );
}

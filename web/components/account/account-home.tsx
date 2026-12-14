"use client";

import { BadgeIndianRupee, Bell, ChevronRight, Coins, HelpCircle, Info, LifeBuoy, LogOut, MapPin, MessageCircle, Package, Repeat, Share2, Tag, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { logout } from "@/app/(auth)/actions";
import { Doodle } from "@/components/decor/doodle";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { useMe, useReferralSummary, useSettings, useUnreadCount } from "@/hooks/use-account";
import { useChatUnread } from "@/hooks/use-support";

function MenuRow({ href, icon: Icon, label, hint }: { href: string; icon: LucideIcon; label: string; hint?: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-4 hover:bg-cream">
        <Icon aria-hidden className="size-5 shrink-0 text-awning" />
        <span className="flex-1 text-sm font-semibold text-ink">{label}</span>
        {hint && <span className="rounded-full bg-cream px-2 py-0.5 text-sm font-semibold text-awning-deep">{hint}</span>}
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </Link>
    </li>
  );
}

/** The app's account tab: who you are, your coins, and everything else one tap away. */
export function AccountHome() {
  const me = useMe();
  const unread = useUnreadCount();
  const chatUnread = useChatUnread();
  const settings = useSettings();
  const referrals = useReferralSummary();
  const [confirming, setConfirming] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [leaving, startLeaving] = useTransition();
  const user = me.data;
  const phone = settings.data?.supportPhone;
  const email = settings.data?.supportEmail;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      <div>
        <section aria-label="Your profile" className="rounded-xl border border-line bg-surface">
          <div className="flex items-center gap-3 p-4">
            <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-cream font-display text-lg font-bold text-awning-deep">
              {user?.name.charAt(0).toUpperCase() ?? "·"}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold text-ink">{user?.name ?? "Loading…"}</p>
              <p className="truncate text-sm text-ink-soft">{user?.email}</p>
            </div>
          </div>
          <Link href="/account/coins" className="mx-4 mb-4 flex min-h-12 items-center justify-between rounded-xl border border-line bg-cream px-4 text-ink hover:border-awning">
            <span className="flex items-center gap-2 font-semibold">
              <Coins aria-hidden className="size-5 text-awning" /> GroLo coins
            </span>
            <span className="font-display text-lg font-bold text-awning-deep">{user?.coinBalance ?? "–"}</span>
          </Link>
        </section>
        {/* Only the two-column layout leaves room under the profile card; on one column it would push the menu down. */}
        <Doodle name="explorer" className="mt-8 hidden max-w-72 lg:block" />
      </div>

      <div className="space-y-4">
        <nav aria-label="Account">
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            <MenuRow href="/orders" icon={Package} label="My orders" />
            <MenuRow href="/subscriptions" icon={Repeat} label="My subscriptions" />
            <MenuRow href="/account/addresses" icon={MapPin} label="Saved addresses" />
            <MenuRow href="/account/coins" icon={Coins} label="GroLo coins" hint={user ? String(user.coinBalance) : undefined} />
            <MenuRow href="/account/memberships" icon={BadgeIndianRupee} label="Shop memberships" />
            {referrals.data?.enabled && <MenuRow href="/account/profile" icon={Share2} label="Refer & earn" hint={referrals.data.referralCode} />}
            <MenuRow href="/chat" icon={MessageCircle} label="Messages" hint={chatUnread.data ? `${chatUnread.data} new` : undefined} />
            <MenuRow href="/tickets" icon={LifeBuoy} label="Support tickets" />
            <MenuRow href="/account/notifications" icon={Bell} label="Notifications" hint={unread.data ? `${unread.data} new` : undefined} />
            <MenuRow href="/account/profile" icon={UserRound} label="Edit profile" />
            <MenuRow href="/offers" icon={Tag} label="Offers & coupons" />
            <MenuRow href="/about" icon={Info} label="About GroLo" />
          </ul>
        </nav>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          <li>
            <button type="button" onClick={() => setHelpOpen(true)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left font-semibold hover:bg-cream">
              <HelpCircle aria-hidden className="size-5 text-awning" /> Help &amp; support
            </button>
          </li>
          <li>
            <button type="button" onClick={() => setConfirming(true)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left font-semibold text-danger hover:bg-cream">
              <LogOut aria-hidden className="size-5" /> Log out
            </button>
          </li>
        </ul>
      </div>

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Help & support" description="The store team is happy to help.">
        <div className="flex flex-col gap-2">
          {phone && (
            <a href={`tel:${phone}`} className="flex min-h-12 items-center justify-center rounded-xl border border-awning font-semibold text-awning-deep hover:bg-cream">
              Call {phone}
            </a>
          )}
          {email && (
            <a href={`mailto:${email}`} className="flex min-h-12 items-center justify-center rounded-xl border border-awning font-semibold text-awning-deep hover:bg-cream">
              Email {email}
            </a>
          )}
          {!phone && !email && <p className="text-ink-soft">Contact the store for help.</p>}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirming}
        title="Log out?"
        message="You'll need to sign in again to see your basket and orders."
        confirmLabel="Log out"
        destructive
        busy={leaving}
        onCancel={() => setConfirming(false)}
        onConfirm={() => startLeaving(() => logout())}
      />
    </div>
  );
}

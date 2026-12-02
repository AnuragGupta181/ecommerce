import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Suspense } from "react";
import { getPortalProfile } from "@/lib/server/session";
import { homeHref, type Portal } from "./nav-items";
import { NavList, SidebarNav } from "./sidebar-nav";

export function Sidebar({ portal }: { portal: Portal }) {
  return (
    <div className="hidden w-[248px] shrink-0 lg:block">
      <aside className="fixed inset-y-0 left-0 z-20 flex w-[248px] flex-col overflow-hidden border-r border-line bg-surface">
        <Link href={homeHref(portal)} className="flex h-16 shrink-0 items-center gap-2.5 border-b border-line px-6">
          <Logo variant="wordmark" className="h-6 w-auto" />
          <span className="text-base font-semibold text-ink-500">{portal === "vendor" ? "Shop" : "Admin"}</span>
        </Link>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-12">
          <Suspense fallback={<NavList portal={portal} superAdmin={false} pathname={null} />}>
            <ProfileAwareNav portal={portal} />
          </Suspense>
        </div>
      </aside>
    </div>
  );
}

/** Reads the profile cookie (request-time data), so it streams in behind Suspense. */
async function ProfileAwareNav({ portal }: { portal: Portal }) {
  const profile = await getPortalProfile();
  return <SidebarNav portal={portal} superAdmin={profile.isSuperAdmin} />;
}

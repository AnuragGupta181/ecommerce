import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Suspense } from "react";
import { getPortalProfile } from "@/lib/server/session";
import { homeHref, type Portal } from "./nav-items";
import { NavList, SidebarNav } from "./sidebar-nav";

export function Sidebar({ portal }: { portal: Portal }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col overflow-y-auto border-r border-line bg-surface lg:flex">
      <Link href={homeHref(portal)} className="flex h-16 items-center gap-2.5 border-b border-line px-6">
        <Logo variant="wordmark" className="h-6 w-auto" />
        <span className="text-base font-semibold text-ink-500">{portal === "vendor" ? "Shop" : "Admin"}</span>
      </Link>
      <Suspense fallback={<NavList portal={portal} superAdmin={false} pathname={null} />}>
        <ProfileAwareNav portal={portal} />
      </Suspense>
    </aside>
  );
}

/** Reads the profile cookie (request-time data), so it streams in behind Suspense. */
async function ProfileAwareNav({ portal }: { portal: Portal }) {
  const profile = await getPortalProfile();
  return <SidebarNav portal={portal} superAdmin={profile.isSuperAdmin} />;
}

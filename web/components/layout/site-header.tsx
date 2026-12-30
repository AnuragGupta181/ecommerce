import { UserRound } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { HeaderRider } from "@/components/decor/line-art";
import { Bunting } from "@/components/market/decor";
import { LocationPicker } from "@/components/location/location-picker";
import { HeaderBasket } from "./basket-link";
import { NotificationBell } from "./notification-bell";
import { PROFILE_COOKIE, parseProfile } from "@/lib/auth/session";
import { LOCATION_COOKIE, parseLocation } from "@/lib/location";
import { ScrollHeader } from "./scroll-header";
import { SearchBox } from "./search-box";

/**
 * Phones and tablets: the navy logo with the tagline, as in the app. Desktop: the navy sign.
 * 2.75rem is the smallest height at which the gold "INDIA" stays readable (docs/brand/README.md).
 * The label includes the visible tagline so voice control matches what is on screen (WCAG 2.5.3).
 */
function HeaderLogo({ selected = false }: { selected?: boolean }) {
  return (
    <Link href="/" aria-label="GroLo India, your neighbourhood store, back to the market" className="shrink-0 rounded-xl">
      <span className="flex flex-col gap-0.5 lg:hidden">
        <Logo title="" className="h-11 w-auto self-start" />
        <span hidden={selected} className="text-xs font-semibold text-ink-soft">
          Your neighbourhood store
        </span>
      </span>
      <span className="hidden rounded-xl border-[0.1875rem] border-wood-dark bg-sign px-3 py-1 shadow-crate lg:block">
        <Logo tone="sign" title="" className="h-11 w-auto" />
      </span>
    </Link>
  );
}

/** Awning-striped header. Reads cookies, so the layout renders it inside <Suspense>. */
export async function SiteHeader() {
  const jar = await cookies();
  const profile = parseProfile(jar.get(PROFILE_COOKIE)?.value);
  const location = parseLocation(jar.get(LOCATION_COOKIE)?.value);
  const firstName = profile?.name.split(" ")[0];

  return (
    <HeaderFrame>
      {/* Phones and tablets: logo and bell, then the location card on its own row, then search.
          Desktop: one row. Phones float the basket at the bottom right instead (FloatingBasket). */}
      <div className={location ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 lg:flex lg:gap-3" : "flex flex-wrap items-center gap-x-2 gap-y-3 lg:flex-nowrap lg:gap-3"}>
        <HeaderLogo selected={Boolean(location)} />
        <Suspense fallback={<div className="hidden flex-1 lg:block" />}>
          <SearchBox className="hidden flex-1 lg:block" />
        </Suspense>
        <div className={location ? "col-start-1 row-start-2 min-w-0" : "order-last w-full lg:order-none lg:w-auto"}>
          <LocationPicker location={location} compact />
        </div>
        <div className="col-start-2 row-start-1 row-span-2 ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
          <Link
            href={profile ? "/account" : "/login"}
            className="hidden min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-ink hover:bg-cream sm:flex"
            data-testid="account-link"
          >
            <UserRound aria-hidden className="size-5" />
            <span className="max-w-[8rem] truncate">{firstName ? `Hi, ${firstName}` : "Sign in"}</span>
          </Link>
          <NotificationBell signedIn={Boolean(profile)} />
          <HeaderBasket />
        </div>
      </div>
      <Suspense fallback={<div className="mt-3 h-12 lg:hidden" />}>
        <SearchBox className="mt-3 lg:hidden" />
      </Suspense>
    </HeaderFrame>
  );
}

function HeaderFrame({ children }: { children: React.ReactNode }) {
  return (
    <ScrollHeader>
      {/* The app has no awning strip: phones get the bunting alone, hanging from the top edge. */}
      <div aria-hidden className="awning-stripes hidden h-2.5 [--stripes:24] lg:block" />
      <Bunting flags={21} desktopFlags={110} className="flex overflow-hidden lg:overflow-x-clip lg:overflow-y-visible lg:pt-0.5" />
      <div className="shell py-2 sm:py-3">{children}</div>
      <HeaderRider />
    </ScrollHeader>
  );
}

/** Same footprint as the real header, so nothing jumps when it streams in. */
export function SiteHeaderFallback() {
  return (
    <HeaderFrame>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3 lg:flex-nowrap lg:gap-3">
        <HeaderLogo />
        <div className="order-last h-14 w-full rounded-2xl bg-cream lg:order-none lg:h-11 lg:w-40 lg:rounded-xl" />
        <div className="ml-auto size-11 rounded-full bg-cream" />
      </div>
      <div className="mt-3 h-12 rounded-xl bg-cream lg:hidden" />
    </HeaderFrame>
  );
}

import { UserRound } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { HeaderRider } from "@/components/decor/line-art";
import { Bunting } from "@/components/market/decor";
import { LocationPicker } from "@/components/location/location-picker";
import { HeaderBasket } from "./basket-link";
import { PROFILE_COOKIE, parseProfile } from "@/lib/auth/session";
import { LOCATION_COOKIE, parseLocation } from "@/lib/location";
import { SearchBox } from "./search-box";

function HeaderLogo() {
  return (
    <Link href="/" aria-label="GroLo India, back to the market" className="shrink-0 rounded-xl border-[0.1875rem] border-wood-dark bg-sign px-3 py-1.5 shadow-crate">
      <Logo variant="wordmark" tone="sign" title="" className="h-5 w-auto sm:h-6" />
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
      <div className="flex items-center gap-2 sm:gap-3">
        <HeaderLogo />
        <Suspense fallback={<div className="hidden flex-1 lg:block" />}>
          <SearchBox className="hidden flex-1 lg:block" />
        </Suspense>
        {/* Phones and tablets float the basket at the bottom right instead (FloatingBasket). */}
        <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
          <Link
            href={profile ? "/account" : "/login"}
            className="hidden min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-ink hover:bg-cream sm:flex"
            data-testid="account-link"
          >
            <UserRound aria-hidden className="size-5" />
            <span className="max-w-[8rem] truncate">{firstName ? `Hi, ${firstName}` : "Sign in"}</span>
          </Link>
          <LocationPicker location={location} compact />
          <HeaderBasket />
        </div>
      </div>
      <Suspense fallback={<div className="mt-2 h-12 lg:hidden" />}>
        <SearchBox className="mt-2 lg:hidden" />
      </Suspense>
    </HeaderFrame>
  );
}

function HeaderFrame({ children }: { children: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b-4 border-awning bg-page/95 backdrop-blur-none">
      <div aria-hidden className="awning-stripes h-2.5 [--stripes:24]" />
      <Bunting flags={21} className="hidden pt-0.5 sm:flex" />
      <div className="shell py-2 sm:py-3">{children}</div>
      <HeaderRider />
    </header>
  );
}

/** Same footprint as the real header, so nothing jumps when it streams in. */
export function SiteHeaderFallback() {
  return (
    <HeaderFrame>
      <div className="flex items-center gap-3">
        <HeaderLogo />
        <div className="h-11 w-40 rounded-xl bg-cream" />
      </div>
      <div className="mt-2 h-12 rounded-xl bg-cream lg:hidden" />
    </HeaderFrame>
  );
}

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useSession } from "@/components/providers";
import { loginUrl } from "@/lib/auth/routes";
import { withIntent, type Intent } from "@/lib/intent";

/**
 * Guests browse everything; protected actions (basket, wishlist, buying) go through `guard`.
 * A guest is sent to login, and the intent comes back with them so the action completes.
 */
export function useRequireAuth() {
  const { signedIn } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const guard = useCallback(
    (action: () => void, intent?: Intent) => {
      if (signedIn) {
        action();
        return;
      }
      const search = searchParams.toString();
      const here = `${pathname}${search ? `?${search}` : ""}`;
      router.push(loginUrl(intent ? withIntent(here, intent) : here));
    },
    [signedIn, router, pathname, searchParams],
  );

  return { signedIn, guard };
}

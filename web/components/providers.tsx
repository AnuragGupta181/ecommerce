"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Suspense, createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ApiError } from "@/lib/api-error";
import type { ShopperProfile } from "@/lib/auth/session";
import { SESSION_EXPIRED_EVENT } from "@/lib/client/api";

type SessionValue = { profile: ShopperProfile | null; signedIn: boolean };

const SessionContext = createContext<Promise<ShopperProfile | null>>(Promise.resolve(null));

/**
 * Who is shopping, as the server saw it on this request. Display and gating only; the API enforces.
 * Suspends until the cookie read resolves, so callers sit inside <Suspense> and the shell stays static.
 */
export function useSession(): SessionValue {
  const profile = use(use(SessionContext));
  return { profile, signedIn: profile !== null };
}

/** Who the cached data belongs to: personal fields (wishlist hearts, buy again) differ per account. */
export function useViewer(): string {
  return useSession().profile?.email ?? "guest";
}

/**
 * Login and logout are client navigations, so the query cache would outlive the account that
 * filled it. When the signed-in identity changes, drop everything rather than show the last
 * shopper's purchases or wishlist to the next one. Reset (not clear) so what is on screen,
 * like the basket badge, refetches for the new shopper.
 */
function SessionCacheGuard() {
  const viewer = useViewer();
  const queryClient = useQueryClient();
  const previous = useRef(viewer);
  useEffect(() => {
    if (previous.current === viewer) return;
    previous.current = viewer;
    void queryClient.resetQueries();
  }, [viewer, queryClient]);
  return null;
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        // Client errors (404, 409, validation) won't fix themselves on retry; network blips might.
        retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  });
}

export function Providers({ profilePromise, children }: { profilePromise: Promise<ShopperProfile | null>; children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  const router = useRouter();

  useEffect(() => {
    // The server cleared the session (refresh token revoked): re-render so the header shows a guest.
    const onExpired = () => {
      queryClient.removeQueries({ queryKey: ["me"] });
      router.refresh();
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [queryClient, router]);

  return (
    <SessionContext value={profilePromise}>
      <QueryClientProvider client={queryClient}>
        {children}
        <Suspense>
          <SessionCacheGuard />
        </Suspense>
        <Toaster
          position="top-center"
          toastOptions={{ classNames: { toast: "!bg-surface !text-ink !border-line !font-sans", title: "!font-semibold" } }}
        />
      </QueryClientProvider>
    </SessionContext>
  );
}

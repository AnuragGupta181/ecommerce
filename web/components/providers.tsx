"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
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
        <Toaster
          position="top-center"
          toastOptions={{ classNames: { toast: "!bg-surface !text-ink !border-line !font-sans", title: "!font-semibold" } }}
        />
      </QueryClientProvider>
    </SessionContext>
  );
}

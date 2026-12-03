"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const AUTH_PATHS = ["/login", "/signup", "/forgot-password"];

/** True on the sign in, sign up and forgot password pages, which draw their own awning instead of the site header. */
export function useIsAuthPath() {
  const pathname = usePathname();
  return AUTH_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Keeps the shared header out of the auth pages. The children still render on the server; they are just not shown. */
export function HideOnAuth({ children }: { children: ReactNode }) {
  return useIsAuthPath() ? null : children;
}

/** The opposite: shown only on the auth pages. */
export function ShowOnAuth({ children }: { children: ReactNode }) {
  return useIsAuthPath() ? children : null;
}

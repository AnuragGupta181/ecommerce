"use client";

import { useSyncExternalStore } from "react";

/** Stock and shop status change under the shopper; poll while the tab is visible, no sockets (same as the app). */
export const LIVE_STOCK_INTERVAL = 25_000;

function subscribe(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

export function useLiveInterval(ms: number = LIVE_STOCK_INTERVAL): number | false {
  const visible = useSyncExternalStore(
    subscribe,
    () => document.visibilityState === "visible",
    () => false,
  );
  return visible ? ms : false;
}

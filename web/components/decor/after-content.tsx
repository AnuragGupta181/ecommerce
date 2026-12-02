"use client";

import { useSyncExternalStore, type ReactNode } from "react";

/**
 * Holds decoration back until the page has finished loading and the browser is idle, so
 * product photos, text and the first banner never queue behind it. Nothing is in the server
 * HTML, so crawlers and the first paint see only the content. Shoppers with Data Saver on never
 * download it. One shared flag: after the first page, client-side navigations show it at once.
 */

let ready = false;
let scheduled = false;
const listeners = new Set<() => void>();

function markReady() {
  ready = true;
  for (const listener of listeners) listener();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return;
  // The 2 s cap stops a busy page (an endless carousel) from keeping it hidden forever.
  const whenIdle = () => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(markReady, { timeout: 2000 }) : window.setTimeout(markReady, 300));
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  schedule();
  return () => {
    listeners.delete(listener);
  };
}

export function AfterContent({ children }: { children: ReactNode }) {
  const show = useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
  return show ? children : null;
}

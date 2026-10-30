"use client";

import dynamic from "next/dynamic";
import { useEffect, type ComponentProps } from "react";
import type { PosScreen } from "./pos-screen";

/** The counter keeps parked bags in localStorage, so it renders in the browser only. */
const Screen = dynamic(() => import("./pos-screen").then((module) => module.PosScreen), {
  ssr: false,
  loading: () => <p className="text-ink-500">Opening the counter…</p>,
});

export function PosClient(props: ComponentProps<typeof PosScreen>) {
  // Lets the POS page open again with no internet (see public/pos-sw.js).
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/pos-sw.js", { scope: "/vendor/pos" }).catch(() => undefined);
  }, []);
  return <Screen {...props} />;
}

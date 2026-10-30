"use client";

import dynamic from "next/dynamic";

/** The counter keeps parked bags in localStorage, so it renders in the browser only. */
export const PosClient = dynamic(() => import("./pos-screen").then((module) => module.PosScreen), {
  ssr: false,
  loading: () => <p className="text-ink-500">Opening the counter…</p>,
});

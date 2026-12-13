"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type RenderOptions = { sitekey: string; action: string; theme: "light"; size: "flexible"; "response-field-name": string };
type TurnstileApi = { render: (el: HTMLElement, options: RenderOptions) => string; reset: (id: string) => void; remove: (id: string) => void };

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/**
 * Cloudflare Turnstile inside an auth form. It adds a hidden `cf-turnstile-response` field that
 * the Server Action verifies. Tokens are single use, so a new `resetKey` (the form's last result)
 * asks for a fresh one before the shopper retries. Renders nothing when no site key is set.
 */
export function TurnstileWidget({ action, resetKey }: { action: string; resetKey?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [ready, setReady] = useState(() => typeof window !== "undefined" && Boolean(window.turnstile));

  useEffect(() => {
    if (!SITE_KEY || !ready || !box.current || !window.turnstile) return;
    const api = window.turnstile;
    widgetId.current = api.render(box.current, {
      sitekey: SITE_KEY,
      action,
      theme: "light",
      size: "flexible",
      "response-field-name": "cf-turnstile-response",
    });
    return () => {
      if (widgetId.current) api.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [ready, action]);

  useEffect(() => {
    if (resetKey === undefined || !widgetId.current) return;
    window.turnstile?.reset(widgetId.current);
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return (
    <>
      <Script src={SCRIPT_URL} strategy="afterInteractive" onReady={() => setReady(true)} />
      <div ref={box} className="min-h-[65px]" />
    </>
  );
}

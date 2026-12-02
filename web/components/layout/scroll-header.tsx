"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ScrollHeader({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = ref.current!;
    const desktop = window.matchMedia("(min-width: 64rem)");
    let anchor = window.scrollY;
    function update() {
      const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight));
      header.style.setProperty("--header-offset", `max(-100%, -${y}px)`);
      const hidden = header.dataset.hidden === "true";
      if (desktop.matches || y <= 0 || header.querySelector("dialog[open], input:focus, :focus-visible")) {
        header.dataset.hidden = "false";
      } else if (hidden ? anchor - y >= 8 : y - anchor >= 20) {
        header.dataset.hidden = String(!hidden);
      } else {
        anchor = hidden ? Math.max(anchor, y) : Math.min(anchor, y);
        return;
      }
      anchor = y;
    }
    window.addEventListener("scroll", update, { passive: true });
    desktop.addEventListener("change", update);
    return () => {
      window.removeEventListener("scroll", update);
      desktop.removeEventListener("change", update);
    };
  }, []);

  return (
    <header ref={ref} onFocusCapture={() => { if (ref.current) ref.current.dataset.hidden = "false"; }}
      className="sticky top-0 z-40 bg-page/95 transition-transform duration-150 max-lg:data-[hidden=true]:translate-y-[var(--header-offset)] motion-reduce:transition-none lg:border-b-4 lg:border-awning">
      {children}
    </header>
  );
}

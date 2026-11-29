"use client";

import { useEffect, useState } from "react";

/** The value once it has stopped changing for `delayMs` (typeahead waits for a pause in typing). */
export function useDebounced<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

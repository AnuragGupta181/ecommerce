/**
 * Which pages need a signed-in shopper. Everything else (the store, products, shops, search,
 * categories) is open to guests; protected actions on those pages ask for login when used.
 */
export const PROTECTED_PREFIXES = ["/cart", "/checkout", "/order-success", "/orders", "/account", "/wishlist", "/chat", "/tickets", "/subscriptions", "/review", "/membership"];

export function needsLogin(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export const AUTH_PAGES = ["/login", "/signup", "/forgot-password"];

export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.includes(pathname);
}

/**
 * Where to go after login. Only same-site paths: `//evil.example` and `/\evil.example` are
 * protocol-relative to a browser, so anything not a plain `/path` falls back to the store.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  try {
    const url = new URL(next, "http://store.local");
    if (url.origin !== "http://store.local" || isAuthPage(url.pathname)) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

export function loginUrl(next: string): string {
  const target = safeNext(next);
  return target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`;
}

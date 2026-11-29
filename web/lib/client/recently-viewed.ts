/**
 * Recently viewed product ids, kept on this device like the app does. The server prices them for
 * the shopper's location when the search page asks (GET /search/landing?viewed=…).
 */
const KEY = "haat.recentlyViewed";
const MAX = 20;

export function readRecentlyViewed(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function addRecentlyViewed(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([id, ...readRecentlyViewed().filter((existing) => existing !== id)].slice(0, MAX)));
  } catch {
    // Private mode or storage full: recently viewed is a nicety.
  }
}

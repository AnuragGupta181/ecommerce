/** The shopper's recent search terms on this device, newest first (the app keeps the same list). */
const KEY = "haat.recentSearches";
const MAX = 10;

export function readRecentSearches(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((term): term is string => typeof term === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function write(terms: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(terms.slice(0, MAX)));
  } catch {
    // Storage unavailable: recent searches are a nicety.
  }
}

export function addRecentSearch(term: string) {
  const value = term.trim();
  if (!value) return;
  write([value, ...readRecentSearches().filter((existing) => existing.toLowerCase() !== value.toLowerCase())]);
}

export function removeRecentSearch(term: string) {
  write(readRecentSearches().filter((existing) => existing !== term));
}

export function clearRecentSearches() {
  write([]);
}

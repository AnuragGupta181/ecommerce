/** Punctuation that separates words in product names, tags and queries. */
export const WORD_SEPARATORS = "-/(),.&|+:;%_\\\"";
/** Dropped, so "haldirams" finds "Haldiram's" and "सब्जी" finds "सब्ज़ी" (U+093C, the Hindi dot below). */
export const IGNORED_CHARS = "'’\u093C";
/** Each word adds a check per product; nobody types more words than this to find groceries. */
const MAX_WORDS = 8;

/** Splits a query the same way the database search splits names and tags. Pure, unit tested. */
export function searchWords(q: string): string[] {
  const text = [...q.normalize("NFC").toLowerCase()]
    .filter((char) => !IGNORED_CHARS.includes(char))
    .map((char) => (WORD_SEPARATORS.includes(char) ? " " : char))
    .join("");
  return [...new Set(text.split(/\s+/).filter(Boolean))].slice(0, MAX_WORDS);
}

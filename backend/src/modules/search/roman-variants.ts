/**
 * Hindi in Roman letters has no fixed spelling: "doodh" and "dudh", "cheeni" and "chini". Those
 * pairs are two edits apart, beyond the typo search, so the index also stores the short-vowel
 * form of every Hinglish and local tag. No AI call and nothing stored in Postgres.
 */
const RULES: [RegExp, string][] = [
  [/oo/g, "u"],
  [/ee/g, "i"],
  [/aa/g, "a"],
  [/w/g, "v"],
];

export function romanVariants(tags: readonly string[]): string[] {
  const out = new Set<string>();
  for (const tag of tags) {
    if (!/^[a-z0-9 .&'-]+$/.test(tag)) continue;
    const variant = RULES.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), tag);
    if (variant !== tag) out.add(variant);
  }
  return [...out];
}

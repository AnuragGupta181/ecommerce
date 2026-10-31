import { z } from "zod";

/** Profile columns that hold tags, in the order the portal shows them. */
export const TAG_BUCKETS = ["tagsEn", "tagsHi", "tagsHinglish", "tagsLocal", "synonyms", "misspellings"] as const;
export type TagBucket = (typeof TAG_BUCKETS)[number];
export type TagSet = Record<TagBucket, string[]>;

export const MAX_TAGS_PER_BUCKET = 15;
export const MAX_TAG_LENGTH = 40;
const DEVANAGARI = /[ऀ-ॿ]/;
const LATIN_ONLY = /^[a-z0-9 .&'-]+$/;
/** Pack sizes ("1l", "500 g", "1 लीटर"): models add them despite the prompt, and they match every pack. */
const QUANTITY = /(^|\s)\d+(\.\d+)?\s?(kg|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pc|pcs|pack|लीटर|लिटर|किलो|ग्राम|मिली)(\s|$)/;

/** Lowercase, single spaces, no duplicates, capped; `keep` drops entries in the wrong script. */
export function cleanTags(values: readonly string[], keep: (tag: string) => boolean = () => true): string[] {
  const seen = new Set<string>();
  for (const raw of values) {
    const tag = raw.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
    if (!tag || tag.length > MAX_TAG_LENGTH || QUANTITY.test(tag) || !keep(tag) || seen.has(tag)) continue;
    seen.add(tag);
    if (seen.size === MAX_TAGS_PER_BUCKET) break;
  }
  return [...seen];
}

const tagList = (keep?: (tag: string) => boolean) =>
  z
    .array(z.unknown())
    .catch([])
    .default([])
    .transform((values) => cleanTags(values.filter((value): value is string => typeof value === "string"), keep));

/**
 * What the model must return. Missing or malformed lists become empty instead of failing the whole
 * answer, and a Hindi list without Devanagari or a Hinglish list with it is filtered, because models
 * mix scripts. An answer with no English and no Hindi tags at all is rejected so the next provider tries.
 */
export const generatedTagsSchema = z
  .object({
    en: tagList(LATIN_ONLY.test.bind(LATIN_ONLY)),
    hi: tagList((tag) => DEVANAGARI.test(tag)),
    hinglish: tagList(LATIN_ONLY.test.bind(LATIN_ONLY)),
    local: tagList(),
    synonyms: tagList(),
    misspellings: tagList(LATIN_ONLY.test.bind(LATIN_ONLY)),
  })
  .refine((tags) => tags.en.length > 0 && tags.hi.length > 0, "needs English and Hindi tags")
  .transform((tags): TagSet => {
    // A tag counts once: later buckets drop what an earlier one already has.
    const en = new Set(tags.en);
    const hinglish = tags.hinglish.filter((tag) => !en.has(tag));
    const local = tags.local.filter((tag) => !en.has(tag) && !tags.hi.includes(tag) && !hinglish.includes(tag));
    const named = new Set([...tags.en, ...tags.hi, ...hinglish, ...local]);
    const synonyms = tags.synonyms.filter((tag) => !named.has(tag));
    const known = new Set([...named, ...synonyms]);
    return {
      tagsEn: tags.en,
      tagsHi: tags.hi,
      tagsHinglish: hinglish,
      tagsLocal: local,
      synonyms,
      misspellings: tags.misspellings.filter((tag) => !known.has(tag)),
    };
  });

const handTags = z.array(z.string().max(MAX_TAG_LENGTH)).max(MAX_TAGS_PER_BUCKET).transform((tags) => cleanTags(tags));

/** A hand edit: the buckets sent replace what is there and become locked against regeneration. */
export const tagEditSchema = z.object({
  buckets: z.object(Object.fromEntries(TAG_BUCKETS.map((bucket) => [bucket, handTags.optional()])) as Record<TagBucket, z.ZodOptional<typeof handTags>>),
});

/** Regenerate: `buckets` are unlocked first so the model rewrites them; locked others stay. */
export const tagRegenerateSchema = z.object({ buckets: z.array(z.enum(TAG_BUCKETS)).default([]) });

export type TagEdit = z.infer<typeof tagEditSchema>;

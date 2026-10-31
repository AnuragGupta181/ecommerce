import type { ChatMessage } from "../../integrations/ai/ai.js";
/** Asked of the model; the schema still accepts up to MAX_TAGS_PER_BUCKET for hand edits. */
const PROMPT_TAGS_PER_BUCKET = 10;

/** The product fields tags are generated from. A change to any of them regenerates the tags. */
export interface TagSource {
  name: string;
  brand: string | null;
  categories: string[];
  description: string;
  highlights: string[];
  variants: string[];
  tags: string[];
}

const SYSTEM = `You write search tags for a local shopping app in Bihar and eastern Uttar Pradesh, India.
Shoppers type in English, Hindi (Devanagari), Hinglish (Hindi in Roman letters) and Bhojpuri or
village words, often with spelling mistakes. Return words and short phrases (1 to 3 words) a shopper
would actually type to find this product.

Return only a JSON object with these keys, each a list of at most ${PROMPT_TAGS_PER_BUCKET} strings. Fewer strong
tags beat many weak ones: no filler like "online", "pack", "item", "snack" unless it is the product.
- "en": English names, generic names and uses (e.g. "wheat flour", "atta", "chapati flour").
- "hi": Hindi in Devanagari only (e.g. "आटा", "गेहूं का आटा").
- "hinglish": Hindi words in Roman letters only, not English words (e.g. "aata", "gehu ka aata").
- "local": what people in Bhojpuri or Awadhi speaking villages call it, in either script, only
  words that differ from standard Hindi (e.g. mustard oil: "karua tel", "कड़ुआ तेल"; wheat flour:
  "pisan", "गोहूं के पिसान"; coriander leaves: "dhaniya patti", "धनिया पत्ता"). Empty if none.
- "synonyms": other names for the same thing, any language.
- "misspellings": common Roman-letter typos only, never the correct spelling (e.g. "aatta", "ata",
  "wheet flour").

Rules: no prices, no pack sizes or quantities ("1 kg", "500 ml"), no marketing claims, no brand names other than the
product's own brand, nothing unrelated to the product. Leave a list empty rather than guess.`;

export function tagPrompt(source: TagSource): ChatMessage[] {
  const lines = [
    `Product: ${source.name}`,
    source.brand ? `Brand: ${source.brand}` : null,
    source.categories.length ? `Category: ${source.categories.join(" > ")}` : null,
    source.variants.length ? `Variants: ${source.variants.join(", ")}` : null,
    source.highlights.length ? `Highlights: ${source.highlights.join("; ")}` : null,
    source.tags.length ? `Shop tags: ${source.tags.join(", ")}` : null,
    source.description ? `Description: ${source.description}` : null,
  ].filter((line): line is string => line !== null);
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: lines.join("\n") },
  ];
}

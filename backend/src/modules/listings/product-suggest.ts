import { z } from "zod";
import { generateJson, type ChatMessage } from "../../integrations/ai/ai.js";
import { aiEnabled } from "../../integrations/ai/ai-config.js";
import { prisma } from "../../infra/db/prisma.js";
import { logger } from "../../infra/logging/logger.js";
import { AppError } from "../../shared/errors/app-error.js";
import { cleanTags } from "../search/search-tags.schema.js";

const MAX_DESCRIPTION = 400;
const MAX_HIGHLIGHTS = 4;
const MAX_TAGS = 12;

const SYSTEM = `You help a small shop owner in India add a new product to a shopping app. From the product name,
fill in the listing so the owner does not have to type it.

Return only a JSON object with these keys:
- "description": one or two plain sentences (under ${MAX_DESCRIPTION} characters) saying what the product is and how it is used.
- "highlights": up to ${MAX_HIGHLIGHTS} short facts (under 60 characters each) that follow from the name alone.
- "tags": up to ${MAX_TAGS} lowercase words or short phrases (1 to 3 words) a shopper would type to find it: about
  6 in English, 3 in Hindi (Devanagari) and 3 in Hinglish (Hindi in Roman letters).
- "categoryId": the id of the best matching category from the list, or null if none fits well.
- "perishable": true only if it spoils or expires within weeks (milk, curd, paneer, bread, fresh produce, medicine).

Rules: only say what the name tells you: what it is, its brand, its form and its common use. Never invent
ingredients, weights, certifications, health claims, prices or offers, and no judging words such as gentle,
effective, premium, best, fresh or crisp. No pack sizes in tags. Use null or empty lists rather than guess.`;

/** What the model may return; anything malformed becomes empty instead of failing the whole answer. */
export const suggestionSchema = z.object({
  description: z.string().catch("").default("").transform((text) => text.trim().replace(/\s+/g, " ").slice(0, MAX_DESCRIPTION)),
  highlights: z
    .array(z.unknown())
    .catch([])
    .default([])
    .transform((values) =>
      values
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value.length <= 200)
        .slice(0, MAX_HIGHLIGHTS),
    ),
  tags: z
    .array(z.unknown())
    .catch([])
    .default([])
    .transform((values) => cleanTags(values.filter((value): value is string => typeof value === "string")).slice(0, MAX_TAGS)),
  categoryId: z.string().nullable().catch(null).default(null),
  perishable: z.boolean().catch(false).default(false),
});

export type ProductSuggestion = z.infer<typeof suggestionSchema>;
export type SuggestCategory = { id: string; label: string };

/** Optional context the form already has; the admin form sends what the editor picked before asking. */
export interface SuggestHints {
  categoryId?: string | undefined;
  brandId?: string | undefined;
}

export function suggestPrompt(name: string, categories: SuggestCategory[], hints: { category?: string; brand?: string } = {}): ChatMessage[] {
  const list = categories.map((category) => `${category.id}: ${category.label}`).join("\n");
  const context = [hints.brand ? `Brand: ${hints.brand}` : null, hints.category ? `Category already chosen: ${hints.category}` : null].filter((line): line is string => line !== null);
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: `Product name: ${name}\n${context.length ? `${context.join("\n")}\n` : ""}\nCategories:\n${list}` },
  ];
}

/** Drops a category id the model made up, so the form never selects a category that does not exist. */
export function validCategory(suggestion: ProductSuggestion, categories: SuggestCategory[]): ProductSuggestion {
  return categories.some((category) => category.id === suggestion.categoryId) ? suggestion : { ...suggestion, categoryId: null };
}

/**
 * Drafts description, highlights, tags, category and the perishable flag from a product name, so a
 * vendor adding something new only reviews it. Nothing is saved here; the owner edits and submits the form.
 */
export async function suggestProduct(name: string, hints: SuggestHints = {}): Promise<ProductSuggestion> {
  if (!aiEnabled("tags")) throw new AppError("SERVICE_UNAVAILABLE", "Auto-fill is not available right now. Please type the details.");
  const rows = await prisma.category.findMany({
    where: { isActive: true },
    select: { id: true, name: true, parent: { select: { name: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  const categories = rows.map((row) => ({ id: row.id, label: row.parent ? `${row.parent.name} > ${row.name}` : row.name }));
  const brand = hints.brandId ? await prisma.brand.findUnique({ where: { id: hints.brandId }, select: { name: true } }) : null;
  const category = categories.find((row) => row.id === hints.categoryId);
  try {
    const result = await generateJson("tags", suggestionSchema, suggestPrompt(name, categories, { ...(brand ? { brand: brand.name } : {}), ...(category ? { category: category.label } : {}) }), { timeoutMs: 20_000 });
    return validCategory(result.data, categories);
  } catch (error) {
    logger.warn({ err: error instanceof Error ? error.message : String(error) }, "Product suggestion failed");
    throw new AppError("SERVICE_UNAVAILABLE", "Could not fill this in just now. Please type the details or try again.");
  }
}

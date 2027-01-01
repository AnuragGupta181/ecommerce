import { Prisma } from "../../generated/prisma/client.js";
import { prisma, sqlTable } from "../../infra/db/prisma.js";
import { IGNORED_CHARS, searchWords, WORD_SEPARATORS } from "./search-words.js";

/**
 * Splits words exactly as `searchWords` does, with a leading space so " nimb" only matches the start
 * of a word. A chain of replace() because translate() is several times slower on Hindi text.
 */
function searchable(text: Prisma.Sql): Prisma.Sql {
  const spaced = [...WORD_SEPARATORS].reduce((sql, char) => Prisma.sql`replace(${sql}, ${char}, ' ')`, text);
  return Prisma.sql`' ' || ${[...IGNORED_CHARS].reduce((sql, char) => Prisma.sql`replace(${sql}, ${char}, '')`, spaced)}`;
}

/** Where one word matched, best first; null when it matched nowhere. */
const wordRank = (word: string) => Prisma.sql`CASE
  WHEN strpos(name, ${` ${word}`}::text) > 0 THEN 0
  WHEN strpos(groups, ${` ${word}`}::text) > 0 THEN 1
  WHEN strpos(tags, ${` ${word}`}::text) > 0 THEN 2
  WHEN strpos(name, ${word}::text) > 0 THEN 3
  WHEN strpos(misspellings, ${` ${word}`}::text) > 0 THEN 4
END`;

/**
 * Ranked product ids for `q` straight from Postgres, used when the search index is off, failing or
 * empty-handed. Every word must match: name first, then brand or category, then tags in any
 * language, then the middle of a name, then a listed misspelling. Popular products win ties.
 *
 * Tags are stored in lowercase, so only names need lower(). It reads every product instead of using
 * a text index, and `strpos` needs no escaping of what the shopper typed.
 */
export async function searchProductIdsInPostgres(q: string, options: { admin?: boolean; createdByVendorId?: string; limit: number }): Promise<string[]> {
  const words = searchWords(q);
  const code = q.trim().toLowerCase();
  if (!code || (words.length === 0 && !options.admin)) return [];

  const ranks = words.map(wordRank);
  // A null rank makes the sum null, which is how a product missing one word drops out.
  const sum = ranks.length ? Prisma.join(ranks, " + ") : Prisma.sql`NULL::int`;
  const worst = ranks.length ? Prisma.sql`GREATEST(${Prisma.join(ranks)})` : Prisma.sql`NULL::int`;
  // Staff also search by SKU, barcode and link name, and see archived products.
  const codeMatch = options.admin
    ? Prisma.sql`(strpos(slug, ${code}::text) > 0 OR EXISTS (
        SELECT 1 FROM ${sqlTable("ProductVariant")} v WHERE v."productId" = doc.id
        AND (strpos(lower(v.sku), ${code}::text) > 0 OR strpos(lower(v.barcode), ${code}::text) > 0)))`
    : Prisma.sql`false`;

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH doc AS MATERIALIZED (
      SELECT p.id, p.slug, p."isFeatured", p."soldCount", p."ratingAvg",
        ${searchable(Prisma.sql`lower(p.name)`)} AS name,
        ${searchable(Prisma.sql`lower(concat_ws(' ', b.name, c.name, parent.name))`)} AS groups,
        ${searchable(Prisma.sql`concat_ws(' ', array_to_string(p.tags, ' '), array_to_string(s."tagsEn", ' '), array_to_string(s."tagsHi", ' '),
          array_to_string(s."tagsHinglish", ' '), array_to_string(s."tagsLocal", ' '), array_to_string(s.synonyms, ' '))`)} AS tags,
        ${searchable(Prisma.sql`coalesce(array_to_string(s.misspellings, ' '), '')`)} AS misspellings
      FROM ${sqlTable("Product")} p
      JOIN ${sqlTable("Category")} c ON c.id = p."categoryId"
      LEFT JOIN ${sqlTable("Category")} parent ON parent.id = c."parentId"
      LEFT JOIN ${sqlTable("Brand")} b ON b.id = p."brandId"
      LEFT JOIN ${sqlTable("ProductSearchProfile")} s ON s."productId" = p.id
      WHERE ${options.admin ? Prisma.sql`true` : Prisma.sql`p."isActive"`}
        AND ${options.createdByVendorId ? Prisma.sql`p."createdByVendorId" = ${options.createdByVendorId}` : Prisma.sql`true`}
    ), ranked AS (
      SELECT doc.*, ${worst} AS worst, ${sum} AS total, ${codeMatch} AS "codeMatch" FROM doc
    )
    SELECT id FROM ranked
    WHERE total IS NOT NULL OR "codeMatch"
    ORDER BY "codeMatch" DESC, worst, total, "isFeatured" DESC, "soldCount" DESC, "ratingAvg" DESC, id
    LIMIT ${options.limit}`;
  return rows.map((row) => row.id);
}

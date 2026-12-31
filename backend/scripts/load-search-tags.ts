/**
 * Saves the hand-written search tags in prisma/seed-data/search-tags.json (keyed by product slug)
 * without calling any AI provider. They follow the same rules as the model's (search-tags.prompt.ts).
 *
 *   tsx --env-file=<env file> scripts/load-search-tags.ts           # dry run, writes nothing
 *   tsx --env-file=<env file> scripts/load-search-tags.ts --apply
 *
 * Every group is locked, like an edit in the portal, so a later product edit does not replace it
 * with generated tags; "Regenerate" in the portal unlocks a group. Products already locked are
 * left alone unless --force is given, so a rerun never undoes somebody's edit.
 * The live search index picks the tags up at its next rebuild (nightly cron or `pnpm search:reindex`).
 */
import { readFile } from "node:fs/promises";
import { env } from "../src/config/env.js";
import { pool, prisma } from "../src/infra/db/prisma.js";
import { hashTagSource, loadTagSource } from "../src/modules/search/search-profile.service.js";
import { generatedTagsSchema, TAG_BUCKETS } from "../src/modules/search/search-tags.schema.js";

async function main() {
  const apply = process.argv.includes("--apply");
  const force = process.argv.includes("--force");
  const file = new URL("../prisma/seed-data/search-tags.json", import.meta.url);
  const bySlug = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
  console.log(`database host: ${new URL(env.DATABASE_URL).hostname}`);

  const products = await prisma.product.findMany({
    orderBy: { slug: "asc" },
    select: { id: true, slug: true, searchProfile: { select: { lockedBuckets: true } } },
  });
  const slugs = new Set(products.map((product) => product.slug));
  const unknown = Object.keys(bySlug).filter((slug) => !slugs.has(slug));
  const untagged = products.filter((product) => !(product.slug in bySlug)).map((product) => product.slug);
  if (unknown.length) console.log(`not in this database: ${unknown.join(", ")}`);
  if (untagged.length) console.log(`no hand-written tags for: ${untagged.join(", ")}`);

  const due = products.filter((product) => product.slug in bySlug && (force || !product.searchProfile?.lockedBuckets.length));
  // Parsed before the first write, so a bad entry stops the run with nothing saved.
  const rows = await Promise.all(
    due.map(async ({ id, slug }) => {
      const parsed = generatedTagsSchema.safeParse(bySlug[slug]);
      const source = await loadTagSource(prisma, id);
      if (!parsed.success || !source) throw new Error(`${slug}: ${parsed.error?.message ?? "product not found"}`);
      return { productId: id, tags: parsed.data, sourceHash: hashTagSource(source) };
    }),
  );
  console.log(`${apply ? "saving" : "would save"} tags for ${rows.length} of ${products.length} products`);
  if (!apply) return;

  await prisma.$transaction(
    rows.map(({ productId, tags, sourceHash }) => {
      const data = {
        ...tags,
        sourceHash,
        status: "READY" as const,
        attempts: 0,
        lastError: null,
        lockedBuckets: [...TAG_BUCKETS],
        provider: "manual",
        model: "hand-written",
        generatedAt: new Date(),
      };
      return prisma.productSearchProfile.upsert({ where: { productId }, create: { productId, ...data }, update: data });
    }),
  );
  console.log("ok: search tags saved");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

/**
 * Brings product photos in an existing database in line with prisma/seed-data/catalog.json.
 * `pnpm db:seed` skips products that already exist, so photos added to the catalog later never
 * reach a database seeded earlier; this script does that one job.
 *
 *   pnpm db:sync-photos            # dry run: lists what would change, writes nothing
 *   pnpm db:sync-photos --apply    # writes the changes
 *
 * Safe to run again: a product already matching the catalog is skipped. A product whose photos
 * someone changed in the admin or vendor portal is never touched: it is updated only when every
 * photo it has now came from the catalog or is a text placeholder.
 */
import { readFile } from "node:fs/promises";
import { pool, prisma } from "../src/infra/db/prisma.js";

type CatalogProduct = { name: string; slug: string; images: string[] };

const PLACEHOLDER_HOST = "placehold.co";
const isPlaceholder = (url: string) => {
  try {
    return new URL(url).hostname === PLACEHOLDER_HOST;
  } catch {
    return false;
  }
};

async function main() {
  const apply = process.argv.includes("--apply");
  const catalog = JSON.parse(await readFile(new URL("../prisma/seed-data/catalog.json", import.meta.url), "utf8")) as { products: CatalogProduct[] };
  const bySlug = new Map(catalog.products.map((product) => [product.slug, product]));

  const rows = await prisma.product.findMany({
    where: { slug: { in: [...bySlug.keys()] } },
    select: { id: true, slug: true, name: true, images: { orderBy: { sortOrder: "asc" }, select: { url: true } } },
  });

  let updated = 0;
  let edited = 0;
  for (const row of rows) {
    const wanted = bySlug.get(row.slug)!.images;
    const current = row.images.map((image) => image.url);
    if (current.join("\n") === wanted.join("\n")) continue;
    const fromCatalog = current.every((url) => wanted.includes(url) || isPlaceholder(url));
    if (!fromCatalog) {
      edited += 1;
      console.log(`skip  ${row.slug}: photos were changed in a portal`);
      continue;
    }
    console.log(`${apply ? "write" : "would"} ${row.slug}: ${current.length} -> ${wanted.length} photos`);
    if (!apply) continue;
    await prisma.$transaction([
      prisma.productImage.deleteMany({ where: { productId: row.id } }),
      prisma.productImage.createMany({ data: wanted.map((url, sortOrder) => ({ productId: row.id, url, alt: row.name, sortOrder })) }),
    ]);
    updated += 1;
  }

  console.log(apply ? `ok: ${updated} products updated, ${edited} left as edited` : `dry run: nothing written (${edited} left as edited). Add --apply to write.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

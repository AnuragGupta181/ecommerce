/**
 * Loads the launch catalogue (prisma/seed-data/catalog-grocery.json) into a real store: categories
 * and products only. No users, shops, stock, reviews or sold counts, unlike `pnpm db:seed`.
 *
 *   tsx --env-file=<env file> scripts/load-launch-catalog.ts           # dry run, writes nothing
 *   tsx --env-file=<env file> scripts/load-launch-catalog.ts --apply
 *
 * Safe to run again: anything whose slug already exists is left as it is.
 */
import { readFile } from "node:fs/promises";
import { env } from "../src/config/env.js";
import { pool, prisma } from "../src/infra/db/prisma.js";

type Category = { name: string; slug: string; imageUrl: string | null };
type Product = {
  name: string;
  slug: string;
  description: string;
  highlights: string[];
  specs: { label: string; value: string }[];
  tags: string[];
  category: string;
  images: string[];
  variants: { sku: string; label: string; attributes: Record<string, string>; mrp: number; price: number }[];
};

async function main() {
  const apply = process.argv.includes("--apply");
  const file = new URL("../prisma/seed-data/catalog-grocery.json", import.meta.url);
  const catalog = JSON.parse(await readFile(file, "utf8")) as { categories: (Category & { children: Category[] })[]; products: Product[] };
  console.log(`database host: ${new URL(env.DATABASE_URL).hostname}`);

  const ids = new Map((await prisma.category.findMany({ select: { id: true, slug: true } })).map((row) => [row.slug, row.id]));
  const existing = new Set((await prisma.product.findMany({ select: { slug: true } })).map((row) => row.slug));
  const products = catalog.products.filter((product) => !existing.has(product.slug));
  const categories = catalog.categories.flatMap((parent) => [parent, ...parent.children]).filter((category) => !ids.has(category.slug));
  console.log(`${apply ? "adding" : "would add"} ${categories.length} categories and ${products.length} products`);
  if (!apply) return;

  const addCategory = async ({ name, slug, imageUrl }: Category, sortOrder: number, parentId?: string) => {
    if (!ids.has(slug)) ids.set(slug, (await prisma.category.create({ data: { name, slug, imageUrl, sortOrder, parentId }, select: { id: true } })).id);
    return ids.get(slug);
  };
  for (const [index, parent] of catalog.categories.entries()) {
    const parentId = await addCategory(parent, index);
    for (const [childIndex, child] of parent.children.entries()) await addCategory(child, childIndex, parentId);
  }

  for (const { category, images, variants, ...product } of products) {
    const categoryId = ids.get(category);
    const cheapest = [...variants].sort((a, b) => a.price - b.price)[0];
    if (!categoryId || !cheapest) throw new Error(`${product.slug}: unknown category or no pack`);
    await prisma.product.create({
      data: {
        name: product.name,
        slug: product.slug,
        description: product.description,
        highlights: product.highlights,
        specs: product.specs,
        tags: product.tags,
        categoryId,
        minPrice: cheapest.price,
        minMrp: cheapest.mrp,
        discountPercent: Math.round(((cheapest.mrp - cheapest.price) / cheapest.mrp) * 100),
        images: { create: images.map((url, sortOrder) => ({ url, alt: product.name, sortOrder })) },
        variants: { create: variants.map(({ sku, label, attributes, mrp, price }, sortOrder) => ({ sku, label, attributes, mrp, price, stock: 0, sortOrder })) },
      },
    });
  }
  console.log("ok: launch catalogue loaded");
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

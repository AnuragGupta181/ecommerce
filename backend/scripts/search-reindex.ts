/**
 * Rebuilds the Typesense index from Postgres into a new collection and swaps the `products` alias.
 *   pnpm search:reindex
 * Needs TYPESENSE_URL and TYPESENSE_API_KEY; embeds every product when AI_EMBED_CHAIN is set.
 */
import { pool, prisma } from "../src/infra/db/prisma.js";
import { reindexAll } from "../src/modules/search/search-index.service.js";

reindexAll()
  .then((result) => console.log(`Indexed ${result.count} products into ${result.collection} in ${result.ms} ms`))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

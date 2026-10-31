/**
 * Tags every product that has no search tags yet (and retries failed ones).
 *   pnpm search:backfill            PENDING + FAILED products
 *   pnpm search:backfill --force    every product again (after a prompt or model change)
 *   pnpm search:backfill --limit 50 stop after 50 products
 * Safe to stop and rerun: progress is saved per product. When every provider is rate limited it
 * waits a minute (free tiers limit tokens per minute) and carries on, giving up after 30 waits.
 */
import { aiEnabled } from "../src/integrations/ai/ai-config.js";
import { pool, prisma } from "../src/infra/db/prisma.js";
import { ensureSearchProfiles, tagBatch } from "../src/modules/search/search-profile.service.js";

const args = process.argv.slice(2);
const force = args.includes("--force");
const limitArg = args.indexOf("--limit");
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Number.POSITIVE_INFINITY;
const WAIT_MS = 60_000;
const MAX_WAITS = 30;
if (!(limit > 0)) throw new Error("--limit needs a positive number");

async function main() {
  if (!aiEnabled("tags")) throw new Error("AI_TAG_CHAIN is empty; set the AI provider env first (see .env.example)");
  const created = await ensureSearchProfiles();
  if (created) console.log(`Added ${created} missing profiles`);

  const totals = { tagged: 0, unchanged: 0, failed: 0 };
  let afterId: string | undefined;
  let done = 0;
  let waits = 0;
  while (done < limit) {
    const batch = await tagBatch({ limit: Math.min(20, limit - done), concurrency: 3, force, afterId });
    const seen = batch.tagged + batch.unchanged + batch.failed;
    totals.tagged += batch.tagged;
    totals.unchanged += batch.unchanged;
    totals.failed += batch.failed;
    done += seen;
    afterId = batch.lastId;
    console.log(`tagged ${totals.tagged}, unchanged ${totals.unchanged}, failed ${totals.failed}`);
    if (batch.stopped) {
      waits += 1;
      if (waits > MAX_WAITS) {
        console.log(`Stopped: ${batch.stopped}`);
        break;
      }
      console.log(`Rate limited, waiting ${WAIT_MS / 1000}s (${waits}/${MAX_WAITS})`);
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      continue;
    }
    if (seen === 0) break;
  }
  const left = await prisma.productSearchProfile.groupBy({ by: ["status"], _count: true });
  console.log("Profiles:", Object.fromEntries(left.map((row) => [row.status, row._count])));
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  // The pg pool behind the Prisma adapter outlives $disconnect and would keep the process open.
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

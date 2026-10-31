import { cached } from "../../infra/cache/cached.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { tryCache } from "../../infra/cache/cache.js";
import { prisma } from "../../infra/db/prisma.js";
import { addDays, todayIST } from "../pricing/subscription.js";
import { normalizeSearchTerm } from "../products/search-term.js";

/** Days of searches that make up "trending", and how long each day's set lives (one spare day). */
const TRENDING_DAYS = 7;
const DAY_SET_TTL_SECONDS = (TRENDING_DAYS + 1) * 24 * 3600;
const ROLLUP_TOP = 500;

const lastDays = (now: Date) => Array.from({ length: TRENDING_DAYS }, (_, i) => addDays(todayIST(now), -i));

/**
 * Counts a submitted search in today's Redis set: one command, off the database. `zeroResults`
 * also counts it in the no-results set the admin uses to see which tags are missing.
 * Voice sentences and filler are dropped by `normalizeSearchTerm`.
 */
export async function recordSearch(q: string, options: { zeroResults: boolean }, now = new Date()) {
  const term = normalizeSearchTerm(q);
  if (!term) return;
  const day = todayIST(now);
  await tryCache("trending", (kv) => kv.zincr(cacheKeys.searchTrending(day), term, DAY_SET_TTL_SECONDS), undefined);
  if (options.zeroResults) await tryCache("zero-results", (kv) => kv.zincr(cacheKeys.searchZeroResults(day), term, DAY_SET_TTL_SECONDS), undefined);
}

async function topOverDays(key: (day: string) => string, count: number, now: Date) {
  const perDay = await tryCache("ztop", (kv) => kv.ztop(lastDays(now).map(key), count * 3), [] as { member: string; score: number }[][]);
  const totals = new Map<string, number>();
  for (const row of perDay.flat()) totals.set(row.member, (totals.get(row.member) ?? 0) + row.score);
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, count)
    .map(([term, count]) => ({ term, count }));
}

/** Last 7 days from Redis; all-time Postgres counts when Redis is empty or down. */
export async function trendingSearches(count = 10, now = new Date()): Promise<string[]> {
  return cached(cacheKeys.data("search-trending", count), { ttlSeconds: 300, l1Seconds: 60 }, async () => {
    const recent = await topOverDays(cacheKeys.searchTrending, count, now);
    if (recent.length > 0) return recent.map((row) => row.term);
    const terms = await prisma.searchTerm.findMany({ orderBy: { count: "desc" }, take: count, select: { term: true } });
    return terms.map((row) => row.term);
  });
}

/** For the admin search report: what shoppers typed and found nothing for, last 7 days. */
export function zeroResultSearches(count = 50, now = new Date()) {
  return topOverDays(cacheKeys.searchZeroResults, count, now);
}

/**
 * Daily cron part: adds yesterday's counts to Postgres `SearchTerm`, the durable all-time record
 * (Redis sets expire after a week). Runs once per IST day through the cron's run table.
 */
export async function rollUpSearchTerms(now = new Date()) {
  const yesterday = addDays(todayIST(now), -1);
  const [rows = []] = await tryCache("ztop", (kv) => kv.ztop([cacheKeys.searchTrending(yesterday)], ROLLUP_TOP), [] as { member: string; score: number }[][]);
  for (const row of rows) {
    await prisma.searchTerm.upsert({ where: { term: row.member }, update: { count: { increment: row.score } }, create: { term: row.member, count: row.score } });
  }
  return rows.length;
}

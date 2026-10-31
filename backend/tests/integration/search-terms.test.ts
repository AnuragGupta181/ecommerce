import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { setCacheStore } from "../../src/infra/cache/cache.js";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";
import { prisma } from "../../src/infra/db/prisma.js";
import { recordSearch, rollUpSearchTerms, trendingSearches, zeroResultSearches } from "../../src/modules/search/search-terms.service.js";
import { api, unique } from "../helpers.js";

const day = (iso: string) => new Date(`${iso}T06:00:00Z`);

beforeEach(() => setCacheStore(new MemoryKvStore()));
afterAll(() => prisma.$disconnect());

describe("search terms in Redis", () => {
  it("ranks the last 7 days and ignores older days and voice sentences", async () => {
    for (const q of ["Atta", "atta", "chini"]) await recordSearch(q, { zeroResults: false }, day("2031-03-01"));
    await recordSearch("chini", { zeroResults: false }, day("2031-03-05"));
    await recordSearch("chini", { zeroResults: false }, day("2031-03-05"));
    await recordSearch("old", { zeroResults: false }, day("2031-02-20"));
    await recordSearch("can you show me the cheapest mustard oil for cooking at home", { zeroResults: false }, day("2031-03-05"));
    expect(await trendingSearches(5, day("2031-03-06"))).toEqual(["chini", "atta"]);
  });

  it("keeps searches with no results apart for the admin", async () => {
    await recordSearch("karua tel", { zeroResults: true }, day("2031-03-05"));
    await recordSearch("atta", { zeroResults: false }, day("2031-03-05"));
    expect(await zeroResultSearches(10, day("2031-03-05"))).toEqual([{ term: "karua tel", count: 1 }]);
  });

  it("rolls yesterday into Postgres and falls back to it when Redis has nothing", async () => {
    const term = unique("rollup");
    await recordSearch(term, { zeroResults: false }, day("2031-04-01"));
    await recordSearch(term, { zeroResults: false }, day("2031-04-01"));
    expect(await rollUpSearchTerms(day("2031-04-02"))).toBe(1);
    expect((await prisma.searchTerm.findUniqueOrThrow({ where: { term } })).count).toBe(2);
    setCacheStore(new MemoryKvStore());
    expect(await trendingSearches(500, day("2031-04-02"))).toContain(term);
  });

  it("records a customer search that found nothing", async () => {
    const q = unique("nothinghere");
    await api().get("/api/v1/products").query({ q });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await zeroResultSearches(50)).map((row) => row.term)).toContain(q.toLowerCase());
  });
});

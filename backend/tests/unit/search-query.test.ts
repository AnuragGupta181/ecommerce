import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCacheStore } from "../../src/infra/cache/cache.js";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";
import { parseAiConfig, setAiConfig } from "../../src/integrations/ai/ai-config.js";
import { resetKeyCursors } from "../../src/integrations/ai/key-pool.js";
import { MemorySearchIndex } from "../../src/integrations/search/memory.driver.js";
import type { IndexQuery } from "../../src/integrations/search/search-index.port.js";
import { setSearchIndex } from "../../src/integrations/search/search-index.js";
import { searchProductIds } from "../../src/modules/search/search-index.service.js";
import { searchProductIdsInPostgres } from "../../src/modules/search/search-postgres.service.js";

// Unit tests have no database; tests/integration/search-postgres.test.ts covers the real query.
vi.mock("../../src/modules/search/search-postgres.service.js", () => ({ searchProductIdsInPostgres: vi.fn(async () => ["pg"]) }));

let queries: IndexQuery[];
let embedCalls: number;

function indexReturning(hits: Record<string, string[]>) {
  const index = new MemorySearchIndex();
  index.search = async (query) => {
    queries.push(query);
    return (query.vector ? hits.vector : hits.keyword) ?? [];
  };
  setSearchIndex(index);
}

beforeEach(() => {
  queries = [];
  embedCalls = 0;
  setCacheStore(new MemoryKvStore());
  resetKeyCursors();
  setAiConfig(parseAiConfig({ AI_PROVIDERS: "emb", AI_EMBED_CHAIN: "emb", EMB_BASE_URL: "https://emb.test/v1", EMB_EMBED_MODEL: "bge-m3" }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      embedCalls += 1;
      return Response.json({ data: [{ index: 0, embedding: [0.1, 0.2] }] });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  setAiConfig(undefined);
  setSearchIndex(null);
});

describe("searchProductIds", () => {
  it("asks Postgres when no index is configured, or when the index finds nothing", async () => {
    expect(await searchProductIds("atta", { admin: true })).toEqual(["pg"]);
    expect(searchProductIdsInPostgres).toHaveBeenLastCalledWith("atta", expect.objectContaining({ admin: true }));
    indexReturning({ keyword: [] });
    expect(await searchProductIds("atta")).toEqual(["pg"]);
  });

  it("leaves Postgres alone when the index answers", async () => {
    vi.mocked(searchProductIdsInPostgres).mockClear();
    indexReturning({ keyword: ["a", "b", "c"] });
    expect(await searchProductIds("atta")).toEqual(["a", "b", "c"]);
    expect(searchProductIdsInPostgres).not.toHaveBeenCalled();
  });

  it("never embeds while typing or when keywords already found enough", async () => {
    indexReturning({ keyword: ["a", "b", "c"], vector: ["z"] });
    expect(await searchProductIds("biskut")).toEqual(["a", "b", "c"]);
    expect(await searchProductIds("biskut", { semantic: true })).toEqual(["a", "b", "c"]);
    expect(await searchProductIds("dal", { semantic: true })).toEqual(["a", "b", "c"]);
    expect(embedCalls).toBe(0);
  });

  it("retries a thin keyword result as hybrid, and caches the query vector", async () => {
    indexReturning({ keyword: ["a"], vector: ["a", "z"] });
    expect(await searchProductIds("Biskut", { semantic: true })).toEqual(["a", "z"]);
    expect(await searchProductIds("biskut ", { semantic: true })).toEqual(["a", "z"]);
    expect(embedCalls).toBe(1);
    expect(queries.filter((q) => q.vector)).toHaveLength(2);
  });

  it("keeps the keyword hits when embedding fails", async () => {
    indexReturning({ keyword: ["a"] });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })));
    expect(await searchProductIds("biskut", { semantic: true })).toEqual(["a"]);
  });
});

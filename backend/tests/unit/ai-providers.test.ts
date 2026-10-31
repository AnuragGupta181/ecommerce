import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { setCacheStore } from "../../src/infra/cache/cache.js";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";
import { embed, generateJson } from "../../src/integrations/ai/ai.js";
import { parseAiConfig, setAiConfig } from "../../src/integrations/ai/ai-config.js";
import { resetKeyCursors, verdictFor } from "../../src/integrations/ai/key-pool.js";

const baseEnv = {
  AI_PROVIDERS: "groq,openrouter",
  AI_TAG_CHAIN: "groq,openrouter",
  AI_EMBED_CHAIN: "openrouter",
  GROQ_BASE_URL: "https://groq.test/v1",
  GROQ_API_KEYS: "g1, g2 ,g3",
  GROQ_CHAT_MODEL: "llama",
  OPENROUTER_BASE_URL: "https://or.test/v1/",
  OPENROUTER_API_KEYS: "o1",
  OPENROUTER_CHAT_MODEL: "gemma",
  OPENROUTER_EMBED_MODEL: "baai/bge-m3",
};

type Call = { url: string; key: string | undefined; body: { model: string } };
let calls: Call[];

/** Each entry answers one fetch, in order. */
function stubFetch(answers: (Response | Error)[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      calls.push({ url, key: headers.authorization?.replace("Bearer ", ""), body: JSON.parse(String(init.body)) });
      const next = answers.shift();
      if (!next) throw new Error("unexpected fetch");
      if (next instanceof Error) throw next;
      return next;
    }),
  );
}

const chat = (content: string) => Response.json({ choices: [{ message: { content } }] });
const status = (code: number, headers: Record<string, string> = {}) => new Response("nope", { status: code, headers });
const tagSchema = z.object({ tags: z.array(z.string()) });
const ask = () => generateJson("tags", tagSchema, [{ role: "user", content: "tags as JSON" }]);

beforeEach(() => {
  calls = [];
  setCacheStore(new MemoryKvStore());
  resetKeyCursors();
  setAiConfig(parseAiConfig(baseEnv));
});

afterEach(() => {
  vi.unstubAllGlobals();
  setAiConfig(undefined);
});

describe("parseAiConfig", () => {
  it("reads providers by name, trims and dedupes comma separated keys", () => {
    const config = parseAiConfig({ ...baseEnv, GROQ_API_KEYS: "g1,g2,,g1" });
    expect(config.providers.get("groq")?.keys).toEqual(["g1", "g2"]);
    expect(parseAiConfig({ ...baseEnv, GROQ_API_KEYS: `g1","g2` }).providers.get("groq")?.keys).toEqual(["g1", "g2"]);
    expect(config.providers.get("openrouter")?.baseUrl).toBe("https://or.test/v1");
    expect(config.chains.tags.map((p) => p.name)).toEqual(["groq", "openrouter"]);
  });

  it("allows keyless local providers", () => {
    const config = parseAiConfig({ AI_PROVIDERS: "llama", AI_TAG_CHAIN: "llama", LLAMA_BASE_URL: "http://localhost:11434/v1", LLAMA_CHAT_MODEL: "llama3.1" });
    expect(config.providers.get("llama")?.keys).toEqual([]);
  });

  it("parses EXTRA_BODY and sends it with chat requests", async () => {
    setAiConfig(parseAiConfig({ ...baseEnv, GROQ_EXTRA_BODY: '{"reasoning_effort":"low"}' }));
    stubFetch([chat('{"tags":["a"]}')]);
    await ask();
    expect(calls[0]?.body).toMatchObject({ model: "llama", reasoning_effort: "low", response_format: { type: "json_object" } });
    expect(() => parseAiConfig({ ...baseEnv, GROQ_EXTRA_BODY: "[1]" })).toThrow(/GROQ_EXTRA_BODY/);
  });

  it("is off when nothing is configured", () => {
    expect(parseAiConfig({}).chains).toEqual({ tags: [], embed: [] });
  });

  it("fails loudly on a chain naming an unknown provider or one without the model", () => {
    expect(() => parseAiConfig({ ...baseEnv, AI_TAG_CHAIN: "groq,nope" })).toThrow(/not in AI_PROVIDERS/);
    expect(() => parseAiConfig({ ...baseEnv, AI_EMBED_CHAIN: "groq" })).toThrow(/GROQ_EMBED_MODEL/);
    expect(() => parseAiConfig({ ...baseEnv, GROQ_BASE_URL: "" })).toThrow(/GROQ_BASE_URL/);
  });
});

describe("verdictFor", () => {
  it("kills expired keys, cools down rate limited ones and retries server errors", () => {
    expect(verdictFor(401, null).kind).toBe("dead");
    expect(verdictFor(402, null)).toEqual({ kind: "dead", reason: "no credit" });
    expect(verdictFor(429, "12")).toEqual({ kind: "cooldown", seconds: 12 });
    expect(verdictFor(429, null)).toEqual({ kind: "cooldown", seconds: 30 });
    expect(verdictFor(503, null).kind).toBe("retry");
  });
});

describe("generateJson", () => {
  it("rotates keys round robin across calls", async () => {
    stubFetch([chat('{"tags":["a"]}'), chat('{"tags":["b"]}'), chat('{"tags":["c"]}'), chat('{"tags":["d"]}')]);
    for (let i = 0; i < 4; i += 1) await ask();
    expect(calls.map((c) => c.key)).toEqual(["g1", "g2", "g3", "g1"]);
  });

  it("skips an expired key on later calls", async () => {
    stubFetch([status(401), chat('{"tags":["a"]}'), chat('{"tags":["b"]}'), chat('{"tags":["c"]}')]);
    await ask(); // g1 dies, g2 answers
    await ask(); // starts at g2
    await ask(); // starts at g3
    expect(calls.map((c) => c.key)).toEqual(["g1", "g2", "g2", "g3"]);
    resetKeyCursors();
    stubFetch([chat('{"tags":["d"]}')]);
    await ask(); // cursor back at g1, which is still dead
    expect(calls.at(-1)?.key).toBe("g2");
  });

  it("falls through to the next provider when every key of the first fails", async () => {
    stubFetch([status(429, { "retry-after": "5" }), status(500), new Error("timeout"), chat('{"tags":["x"]}')]);
    const result = await ask();
    expect(result).toEqual({ data: { tags: ["x"] }, provider: "openrouter", model: "gemma" });
    expect(calls.at(-1)?.url).toBe("https://or.test/v1/chat/completions");
  });

  it("moves to the next provider on a bad model without burning the other keys", async () => {
    stubFetch([status(404), chat('{"tags":["x"]}')]);
    expect((await ask()).provider).toBe("openrouter");
    expect(calls).toHaveLength(2);
  });

  it("treats output that fails the schema as that provider failing", async () => {
    stubFetch([chat("not json"), chat('```json\n{"tags":["ok"]}\n```')]);
    expect((await ask()).data).toEqual({ tags: ["ok"] });
  });

  it("throws SERVICE_UNAVAILABLE without leaking keys when the whole chain fails", async () => {
    stubFetch([status(500), status(500), status(500), status(500)]);
    const error = await ask().catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(JSON.stringify(error)).not.toMatch(/g1|o1/);
  });

  it("refuses when no provider is configured", async () => {
    setAiConfig(parseAiConfig({}));
    await expect(ask()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

describe("embed", () => {
  it("returns vectors in input order", async () => {
    stubFetch([Response.json({ data: [{ index: 1, embedding: [0, 1] }, { index: 0, embedding: [1, 0] }] })]);
    const result = await embed(["a", "b"]);
    expect(result.data).toEqual([[1, 0], [0, 1]]);
    expect(calls[0]?.body.model).toBe("baai/bge-m3");
  });

  it("rejects a response with the wrong number of vectors", async () => {
    stubFetch([Response.json({ data: [{ index: 0, embedding: [1] }] })]);
    await expect(embed(["a", "b"])).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

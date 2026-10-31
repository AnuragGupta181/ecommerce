import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProductDoc } from "../../src/integrations/search/search-index.port.js";
import { TypesenseSearchIndex } from "../../src/integrations/search/typesense.driver.js";

type Call = { method: string; path: string; body: string | undefined; key: string };
let calls: Call[] = [];

/** Answers by "METHOD /path" prefix; unknown calls fail the test. */
function stubTypesense(routes: Record<string, (body: string | undefined) => Response>) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace("http://ts.test", "");
      const call = { method: init.method ?? "GET", path, body: init.body as string | undefined, key: (init.headers as Record<string, string>)["X-TYPESENSE-API-KEY"] ?? "" };
      calls.push(call);
      const route = Object.keys(routes).find((prefix) => `${call.method} ${path}`.startsWith(prefix));
      if (!route) throw new Error(`unexpected ${call.method} ${path}`);
      return routes[route]!(call.body);
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

const index = () => new TypesenseSearchIndex("http://ts.test/", "admin-key", 4);
const doc = (id: string): ProductDoc => ({
  id, name: "Atta", categories: [], categoryIds: [], tagsEn: [], tagsHi: [], tagsHinglish: [], tagsLocal: [], synonyms: [], misspellings: [],
  shopTags: [], skus: [], barcodes: [], isActive: true, isFeatured: false, soldCount: 0, ratingAvg: 0, minPrice: 0, discountPercent: 0, createdAt: 0,
});
const ok = (body: unknown = {}) => Response.json(body);
const searchResult = (ids: string[]) => ok({ results: [{ hits: ids.map((id) => ({ document: { id } })) }] });

describe("TypesenseSearchIndex", () => {
  it("creates the collection and alias on first write, then imports with the admin key", async () => {
    stubTypesense({
      "GET /aliases/products": () => new Response("not found", { status: 404 }),
      "POST /collections/products/documents/import": (body) => new Response(body!.split("\n").map(() => '{"success":true}').join("\n")),
      "POST /collections": () => ok(),
      "PUT /aliases/products": () => ok(),
    });
    const ts = index();
    await ts.upsert([doc("p1"), doc("p2")]);
    await ts.patch([doc("p3")]);
    const created = JSON.parse(calls.find((c) => c.path === "/collections")!.body!) as { fields: { name: string; num_dim?: number }[] };
    expect(created.fields.find((f) => f.name === "embedding")?.num_dim).toBe(4);
    const imports = calls.filter((c) => c.path.includes("/import"));
    expect(imports.map((c) => c.path)).toEqual(["/collections/products/documents/import?action=upsert", "/collections/products/documents/import?action=emplace"]);
    expect(imports[0]?.body?.split("\n")).toHaveLength(2);
    expect(calls.filter((c) => c.path === "/aliases/products" && c.method === "GET")).toHaveLength(1);
    expect(calls.every((c) => c.key === "admin-key")).toBe(true);
  });

  it("reports documents that failed to import", async () => {
    stubTypesense({
      "GET /aliases/products": () => ok({ collection_name: "products_1" }),
      "POST /collections/products/documents/import": () => new Response('{"success":true}\n{"success":false,"error":"bad field"}'),
    });
    await expect(index().upsert([doc("p1"), doc("p2")])).rejects.toThrow(/1 of 2 failed, first: bad field/);
  });

  it("searches keyword first, filters archived products for customers and matches codes for admins", async () => {
    stubTypesense({ "POST /multi_search": () => searchResult(["p2", "p1"]) });
    expect(await index().search({ q: "aata", limit: 50 })).toEqual(["p2", "p1"]);
    await index().search({ q: "SKU-1", admin: true, createdByVendorId: "v1", limit: 10 });
    const [customer, admin] = calls.map((c) => (JSON.parse(c.body!) as { searches: Record<string, string>[] }).searches[0]!);
    expect(customer).toMatchObject({ filter_by: "isActive:true", sort_by: "_text_match:desc,soldCount:desc,ratingAvg:desc", include_fields: "id" });
    expect(customer?.query_by).not.toContain("skus");
    expect(admin?.query_by).toContain("skus,barcodes");
    expect(admin?.num_typos?.endsWith(",0,0")).toBe(true);
    expect(admin?.filter_by).toBe("createdByVendorId:=`v1`");
  });

  it("sends a hybrid vector query without a custom sort", async () => {
    stubTypesense({ "POST /multi_search": () => searchResult(["p1"]) });
    await index().search({ q: "biskut", vector: [0.1, 0.2, 0.3, 0.4], limit: 20 });
    const search = (JSON.parse(calls[0]!.body!) as { searches: Record<string, string>[] }).searches[0]!;
    expect(search.vector_query).toBe("embedding:([0.1,0.2,0.3,0.4], k:20, distance_threshold:0.5)");
    expect(search.sort_by).toBeUndefined();
  });

  it("rebuilds into a new collection, swaps the alias and drops the old one", async () => {
    stubTypesense({
      "POST /collections/products_": () => ok({ success: true }),
      "POST /collections": () => ok(),
      "GET /aliases/products": () => ok({ collection_name: "products_old" }),
      "PUT /aliases/products": () => ok(),
      "DELETE /collections/products_old": () => ok(),
    });
    async function* batches() {
      yield [doc("p1"), doc("p2")];
      yield [doc("p3")];
    }
    const result = await index().rebuild(batches());
    expect(result.count).toBe(3);
    expect(calls.map((c) => `${c.method} ${c.path.replace(/products_\d+/, "products_new")}`)).toEqual([
      "POST /collections",
      "POST /collections/products_new/documents/import?action=upsert",
      "POST /collections/products_new/documents/import?action=upsert",
      "GET /aliases/products",
      "PUT /aliases/products",
      "DELETE /collections/products_old",
    ]);
  });

  it("drops the half-built collection when the rebuild fails", async () => {
    stubTypesense({
      "POST /collections/products_": () => new Response("boom", { status: 500 }),
      "POST /collections": () => ok(),
      "DELETE /collections/products_": () => ok(),
    });
    async function* batches() {
      yield [doc("p1")];
    }
    await expect(index().rebuild(batches())).rejects.toThrow(/HTTP 500/);
    expect(calls.at(-1)?.method).toBe("DELETE");
  });
});

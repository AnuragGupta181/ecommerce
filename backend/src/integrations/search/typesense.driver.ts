import type { IndexQuery, ProductDoc, SearchIndex } from "./search-index.port.js";

const ALIAS = "products";
const SEARCH_TIMEOUT_MS = 1_000;
const WRITE_TIMEOUT_MS = 15_000;
/** Hybrid hits further than this (cosine distance) are noise, not "related" products. */
const VECTOR_DISTANCE_THRESHOLD = 0.5;

/** Field, weight; name beats tags beats brand/category. Admin also matches codes, without typos. */
const TEXT_FIELDS: [string, number][] = [
  ["name", 10],
  ["tagsEn", 7],
  ["tagsHinglish", 7],
  ["tagsHi", 7],
  ["tagsLocal", 6],
  ["synonyms", 5],
  ["misspellings", 4],
  ["brand", 4],
  ["categories", 3],
  ["shopTags", 3],
];
const CODE_FIELDS: [string, number][] = [
  ["skus", 9],
  ["barcodes", 9],
];

function collectionSchema(name: string, embedDim: number) {
  const strings = (names: string[]) => names.map((field) => ({ name: field, type: "string[]" }));
  return {
    name,
    fields: [
      { name: "name", type: "string" },
      { name: "brand", type: "string", optional: true },
      { name: "brandId", type: "string", optional: true, facet: true },
      { name: "categoryIds", type: "string[]", facet: true },
      ...strings(["categories", "tagsEn", "tagsHi", "tagsHinglish", "tagsLocal", "synonyms", "misspellings", "shopTags", "skus", "barcodes"]),
      { name: "isActive", type: "bool" },
      { name: "isFeatured", type: "bool" },
      { name: "createdByVendorId", type: "string", optional: true },
      { name: "soldCount", type: "int32" },
      { name: "ratingAvg", type: "float" },
      { name: "minPrice", type: "int32" },
      { name: "discountPercent", type: "int32" },
      { name: "createdAt", type: "int64" },
      { name: "embedding", type: "float[]", num_dim: embedDim, optional: true },
    ],
    default_sorting_field: "soldCount",
  };
}

export class TypesenseError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Thin fetch client for the few Typesense calls we make; no SDK, like the AI layer. */
export class TypesenseSearchIndex implements SearchIndex {
  readonly driver = "typesense" as const;
  private ready: Promise<void> | undefined;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly embedDim: number,
  ) {}

  private async call<T>(method: string, path: string, body?: unknown, options: { timeoutMs?: number; jsonl?: boolean } = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl.replace(/\/+$/, "")}${path}`, {
      method,
      headers: { "X-TYPESENSE-API-KEY": this.apiKey, "content-type": options.jsonl ? "text/plain" : "application/json" },
      body: body === undefined ? undefined : options.jsonl ? String(body) : JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? WRITE_TIMEOUT_MS),
    });
    const text = await response.text();
    if (!response.ok) throw new TypesenseError(`Typesense ${method} ${path.split("?")[0]}: HTTP ${response.status} ${text.slice(0, 200)}`, response.status);
    return (options.jsonl ? text : text ? JSON.parse(text) : undefined) as T;
  }

  /** Creates the first collection and alias on first use; later calls reuse the result. */
  private ensure(): Promise<void> {
    this.ready ??= (async () => {
      try {
        await this.call("GET", `/aliases/${ALIAS}`);
      } catch (error) {
        if (!(error instanceof TypesenseError && error.status === 404)) throw error;
        const name = await this.createCollection();
        await this.call("PUT", `/aliases/${ALIAS}`, { collection_name: name });
      }
    })().catch((error: unknown) => {
      this.ready = undefined;
      throw error;
    });
    return this.ready;
  }

  private async createCollection() {
    const name = `${ALIAS}_${Date.now()}`;
    await this.call("POST", "/collections", collectionSchema(name, this.embedDim));
    return name;
  }

  private async importDocs(collection: string, docs: object[], action: "upsert" | "emplace") {
    if (docs.length === 0) return;
    const body = docs.map((doc) => JSON.stringify(doc)).join("\n");
    const result = await this.call<string>("POST", `/collections/${collection}/documents/import?action=${action}`, body, { jsonl: true, timeoutMs: 60_000 });
    const failed = result
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { success: boolean; error?: string })
      .filter((line) => !line.success);
    if (failed.length) throw new TypesenseError(`Typesense import: ${failed.length} of ${docs.length} failed, first: ${failed[0]?.error ?? "unknown"}`);
  }

  async upsert(docs: ProductDoc[]) {
    await this.ensure();
    await this.importDocs(ALIAS, docs, "upsert");
  }

  async patch(docs: Omit<ProductDoc, "embedding">[]) {
    await this.ensure();
    await this.importDocs(ALIAS, docs, "emplace");
  }

  async remove(id: string) {
    await this.ensure();
    try {
      await this.call("DELETE", `/collections/${ALIAS}/documents/${encodeURIComponent(id)}`);
    } catch (error) {
      if (!(error instanceof TypesenseError && error.status === 404)) throw error;
    }
  }

  async search(query: IndexQuery) {
    const fields = query.admin ? [...TEXT_FIELDS, ...CODE_FIELDS] : TEXT_FIELDS;
    const filters = [query.admin ? null : "isActive:true", query.createdByVendorId ? `createdByVendorId:=\`${query.createdByVendorId}\`` : null].filter(Boolean);
    const search: Record<string, unknown> = {
      collection: ALIAS,
      q: query.q,
      query_by: fields.map(([name]) => name).join(","),
      query_by_weights: fields.map(([, weight]) => weight).join(","),
      num_typos: fields.map(([name]) => (name === "skus" || name === "barcodes" ? 0 : 2)).join(","),
      prefix: true,
      text_match_type: "max_weight",
      filter_by: filters.join(" && "),
      include_fields: "id",
      per_page: query.limit,
    };
    if (query.vector) {
      // Hybrid: Typesense fuses keyword and vector ranks itself, so no custom sort here.
      search.vector_query = `embedding:([${query.vector.join(",")}], k:${query.limit}, distance_threshold:${VECTOR_DISTANCE_THRESHOLD})`;
    } else {
      search.sort_by = "_text_match:desc,soldCount:desc,ratingAvg:desc";
    }
    const response = await this.call<{ results: { hits?: { document: { id: string } }[]; error?: string }[] }>("POST", "/multi_search", { searches: [search] }, { timeoutMs: SEARCH_TIMEOUT_MS });
    const result = response.results[0];
    if (!result || result.error) throw new TypesenseError(`Typesense search: ${result?.error ?? "no result"}`);
    return (result.hits ?? []).map((hit) => hit.document.id);
  }

  async rebuild(batches: AsyncIterable<ProductDoc[]>) {
    const name = await this.createCollection();
    let count = 0;
    try {
      for await (const batch of batches) {
        await this.importDocs(name, batch, "upsert");
        count += batch.length;
      }
      const previous = await this.call<{ collection_name: string }>("GET", `/aliases/${ALIAS}`).catch(() => null);
      await this.call("PUT", `/aliases/${ALIAS}`, { collection_name: name });
      this.ready = Promise.resolve();
      if (previous && previous.collection_name !== name) await this.call("DELETE", `/collections/${previous.collection_name}`).catch(() => undefined);
      return { collection: name, count };
    } catch (error) {
      await this.call("DELETE", `/collections/${name}`).catch(() => undefined);
      throw error;
    }
  }

  async ping() {
    await this.call("GET", "/health", undefined, { timeoutMs: SEARCH_TIMEOUT_MS });
  }
}

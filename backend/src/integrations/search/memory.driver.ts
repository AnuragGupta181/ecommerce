import type { IndexQuery, ProductDoc, SearchIndex } from "./search-index.port.js";

const TEXT_FIELDS = ["name", "brand", "categories", "tagsEn", "tagsHi", "tagsHinglish", "tagsLocal", "synonyms", "misspellings", "shopTags"] as const;

/** In-process stand-in for tests: substring match over the same fields, most sold first. */
export class MemorySearchIndex implements SearchIndex {
  readonly driver = "memory" as const;
  readonly docs = new Map<string, ProductDoc>();

  async upsert(docs: ProductDoc[]) {
    for (const doc of docs) this.docs.set(doc.id, doc);
  }

  async patch(docs: Omit<ProductDoc, "embedding">[]) {
    for (const doc of docs) this.docs.set(doc.id, { ...this.docs.get(doc.id), ...doc });
  }

  async remove(id: string) {
    this.docs.delete(id);
  }

  async search(query: IndexQuery) {
    const q = query.q.toLowerCase();
    const fields = query.admin ? [...TEXT_FIELDS, "skus", "barcodes"] as const : TEXT_FIELDS;
    return [...this.docs.values()]
      .filter((doc) => (query.admin || doc.isActive) && (!query.createdByVendorId || doc.createdByVendorId === query.createdByVendorId))
      .filter((doc) => fields.some((field) => [doc[field] ?? []].flat().some((value) => value.toLowerCase().includes(q))))
      .sort((a, b) => b.soldCount - a.soldCount)
      .slice(0, query.limit)
      .map((doc) => doc.id);
  }

  async rebuild(batches: AsyncIterable<ProductDoc[]>) {
    this.docs.clear();
    for await (const batch of batches) await this.upsert(batch);
    return { collection: "memory", count: this.docs.size };
  }

  async ping() {}
}

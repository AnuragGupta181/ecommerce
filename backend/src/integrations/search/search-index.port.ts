/** One product in the search index. Ranking data only: prices shown to users always come from Postgres. */
export interface ProductDoc {
  id: string;
  name: string;
  brand?: string;
  brandId?: string;
  categories: string[];
  categoryIds: string[];
  tagsEn: string[];
  tagsHi: string[];
  tagsHinglish: string[];
  tagsLocal: string[];
  synonyms: string[];
  misspellings: string[];
  shopTags: string[];
  skus: string[];
  barcodes: string[];
  isActive: boolean;
  isFeatured: boolean;
  createdByVendorId?: string;
  soldCount: number;
  ratingAvg: number;
  minPrice: number;
  discountPercent: number;
  /** Unix seconds. */
  createdAt: number;
  embedding?: number[];
}

export interface IndexQuery {
  q: string;
  /** Query embedding for hybrid (keyword + vector) ranking; keyword only without it. */
  vector?: number[];
  /** Admin search sees archived products and matches SKU and barcode. */
  admin?: boolean;
  createdByVendorId?: string;
  limit: number;
}

export type SearchDriver = "typesense" | "memory";

export interface SearchIndex {
  readonly driver: SearchDriver;
  /** Replaces whole documents, embedding included. */
  upsert(docs: ProductDoc[]): Promise<void>;
  /** Updates the given fields and keeps the stored embedding; creates missing documents. */
  patch(docs: Omit<ProductDoc, "embedding">[]): Promise<void>;
  remove(id: string): Promise<void>;
  /** Product ids, best match first. */
  search(query: IndexQuery): Promise<string[]>;
  /** Builds a fresh collection from `batches`, then points the alias at it (no downtime). */
  rebuild(batches: AsyncIterable<ProductDoc[]>): Promise<{ collection: string; count: number }>;
  ping(): Promise<void>;
}

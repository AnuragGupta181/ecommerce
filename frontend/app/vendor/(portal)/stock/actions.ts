"use server";

import { revalidatePath } from "next/cache";
import type { BatchOrder, BatchReceiveInput, CatalogProduct, ListingMovement, StockBatch } from "@/lib/marketplace-types";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireVendor } from "@/lib/server/session";
import type { SearchTags, TagBucket } from "@/lib/types";

export type ListingTerms = { price: number; mrp: number; costPrice: number | null; lowStockThreshold: number; isAvailable: boolean; barcode: string | null };

function refresh() {
  revalidatePath("/vendor/stock");
  revalidatePath("/vendor");
}

export async function searchCatalog(q: string, branchId: string) {
  await requireVendor();
  return runAction(async () => (await api.list<CatalogProduct>("/vendor/listings/catalog", { q, branchId, limit: 20 })).items);
}

export async function createListing(input: ListingTerms & { branchId: string; variantId: string; stock: number }) {
  await requireVendor();
  return runAction(async () => {
    await api.post("/vendor/listings", input);
    refresh();
  });
}

export async function updateListing(id: string, input: ListingTerms) {
  await requireVendor();
  return runAction(async () => {
    await api.patch(`/vendor/listings/${id}`, input);
    refresh();
  });
}

export async function deleteListing(id: string) {
  await requireVendor();
  return runAction(async () => {
    await api.delete(`/vendor/listings/${id}`);
    refresh();
  });
}

export async function adjustListing(id: string, input: { mode: "IN" | "OUT" | "SET"; quantity: number; reason: string; ownerPin?: string }) {
  await requireVendor();
  return runAction(async () => {
    const result = await api.post<{ stock: number }>(`/vendor/listings/${id}/adjust`, input);
    refresh();
    return result;
  });
}

export async function loadMovements(id: string) {
  await requireVendor();
  return runAction(async () => (await api.list<ListingMovement>(`/vendor/listings/${id}/movements`, { limit: 50 })).items);
}

export type ProductSuggestion = { description: string; highlights: string[]; tags: string[]; categoryId: string | null; perishable: boolean };

/** Drafts the listing text from a new product's name; nothing is saved until the form is submitted. */
export async function suggestVendorProduct(name: string) {
  await requireVendor();
  return runAction(() => api.post<ProductSuggestion>("/vendor/products/suggest", { name }));
}

export type VendorProductInput = {
  branchId: string;
  name: string;
  description: string;
  highlights: string[];
  tags: string[];
  categoryId: string;
  brandId: string | null;
  tracksExpiry: boolean;
  gstRateBps: number;
  hsnCode: string | null;
  images: { url: string }[];
  variants: { sku: string; barcode: string | null; unit: "PIECE" | "WEIGHT"; label: string; mrp: number; price: number; costPrice: number | null; stock: number; lowStockThreshold: number }[];
};

export async function createVendorProduct(input: VendorProductInput) {
  await requireVendor();
  return runAction(async () => {
    const product = await api.post<{ id: string }>("/vendor/products", input);
    refresh();
    return product;
  });
}

// ───────────────────────── batches ─────────────────────────

export async function loadBatches(listingId: string, include: "open" | "all" = "open") {
  await requireVendor();
  return runAction(() => api.get<StockBatch[]>(`/vendor/listings/${listingId}/batches`, { include }));
}

export async function receiveBatch(listingId: string, input: BatchReceiveInput) {
  await requireVendor();
  return runAction(async () => {
    const result = await api.post<{ batch: StockBatch; stock: number }>(`/vendor/listings/${listingId}/batches`, input);
    refresh();
    return result;
  });
}

export async function setBatchHold(listingId: string, batchId: string, hold: boolean) {
  await requireVendor();
  return runAction(async () => {
    const result = await api.post<{ batch: StockBatch; stock: number }>(`/vendor/listings/${listingId}/batches/${batchId}/${hold ? "hold" : "release"}`);
    refresh();
    return result;
  });
}

/** null clears the value; undefined leaves it. */
export async function setBatchPrice(listingId: string, batchId: string, input: { salePrice?: number | null; mrp?: number | null }) {
  await requireVendor();
  return runAction(async () => {
    const batch = await api.patch<StockBatch>(`/vendor/listings/${listingId}/batches/${batchId}`, input);
    refresh();
    return batch;
  });
}

export async function writeOffBatch(listingId: string, batchId: string, input: { quantity?: number; reason: string; ownerPin?: string }) {
  await requireVendor();
  return runAction(async () => {
    const result = await api.post<{ batch: StockBatch; stock: number; loss: number | null }>(`/vendor/listings/${listingId}/batches/${batchId}/write-off`, input);
    refresh();
    return result;
  });
}

export async function recallBatch(listingId: string, batchId: string, reason: string) {
  await requireVendor();
  return runAction(async () => {
    const result = await api.post<{ batch: StockBatch; stock: number; orders: BatchOrder[] }>(`/vendor/listings/${listingId}/batches/${batchId}/recall`, { reason });
    refresh();
    return result;
  });
}

export async function loadBatchOrders(listingId: string, batchId: string) {
  await requireVendor();
  return runAction(() => api.get<BatchOrder[]>(`/vendor/listings/${listingId}/batches/${batchId}/orders`));
}


/** Search tags: the backend lets a shop edit only products it created. */
export async function saveProductSearchTags(productId: string, buckets: Partial<Record<TagBucket, string[]>>) {
  await requireVendor();
  return runAction(() => api.put<SearchTags>(`/vendor/products/${productId}/search-tags`, { buckets }));
}

export async function regenerateProductSearchTags(productId: string, buckets: TagBucket[]) {
  await requireVendor();
  return runAction(() => api.post<SearchTags>(`/vendor/products/${productId}/search-tags/regenerate`, { buckets }));
}

/** Photos of a product the shop created; the backend refuses catalog products it does not own. */
export async function saveVendorProductPhotos(productId: string, urls: string[]) {
  await requireVendor();
  return runAction(async () => {
    await api.patch(`/vendor/products/${productId}`, { images: urls.map((url) => ({ url })) });
    revalidatePath(`/vendor/stock/products/${productId}`);
    refresh();
  });
}

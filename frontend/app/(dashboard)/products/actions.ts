"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/session";
import type { ProductDetail, ProductInput, SearchTags, TagBucket } from "@/lib/types";

export async function saveProduct(id: string | null, input: ProductInput) {
  await requireAdmin();
  return runAction(async () => {
    const product = id
      ? await api.patch<ProductDetail>(`/admin/products/${id}`, input)
      : await api.post<ProductDetail>("/admin/products", input);
    revalidatePath("/products");
    revalidatePath("/inventory");
    return { id: product.id };
  });
}

export type ProductSuggestion = { description: string; highlights: string[]; tags: string[]; categoryId: string | null; perishable: boolean };

/** Drafts description, highlights and tags from the name; nothing is saved until the form is submitted. */
export async function suggestProductDetails(input: { name: string; categoryId?: string; brandId?: string }) {
  await requireAdmin();
  return runAction(() => api.post<ProductSuggestion>("/admin/products/suggest", input));
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  return runAction(async () => {
    const result = await api.delete<{ archived: boolean }>(`/admin/products/${id}`);
    revalidatePath("/products");
    return result;
  });
}

export async function setProductActive(id: string, isActive: boolean) {
  await requireAdmin();
  return runAction(async () => {
    await api.patch(`/admin/products/${id}`, { isActive });
    revalidatePath("/products");
  });
}

export async function saveSearchTags(id: string, buckets: Partial<Record<TagBucket, string[]>>) {
  await requireAdmin();
  return runAction(() => api.put<SearchTags>(`/admin/products/${id}/search-tags`, { buckets }));
}

/** Waits for the model (a few seconds); `buckets` are unlocked so the model rewrites them too. */
export async function regenerateSearchTags(id: string, buckets: TagBucket[]) {
  await requireAdmin();
  return runAction(async () => {
    const tags = await api.post<SearchTags>(`/admin/products/${id}/search-tags/regenerate`, { buckets });
    revalidatePath("/products");
    return tags;
  });
}

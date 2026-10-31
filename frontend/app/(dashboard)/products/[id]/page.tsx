import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductForm } from "@/components/products/product-form";
import { SearchTagsPanel } from "@/components/products/search-tags-panel";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/server/api";
import type { Brand, Category, ProductDetail, SearchTags, Settings } from "@/lib/types";
import { regenerateSearchTags, saveSearchTags } from "../actions";

export const metadata: Metadata = { title: "Edit product" };

export default function EditProductPage({ params }: PageProps<"/products/[id]">) {
  return (
    <>
      <PageHeader title="Edit product" description="Stock is changed from Inventory so every change is audited" />
      <Suspense fallback={<TableSkeleton />}>
        <EditProductForm params={params} />
      </Suspense>
      <div className="mt-6">
        <Suspense fallback={<TableSkeleton />}>
          <ProductSearchTags params={params} />
        </Suspense>
      </div>
    </>
  );
}

async function EditProductForm({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, categories, brands, settings] = await Promise.all([
    api.get<ProductDetail>(`/admin/products/${id}`).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    }),
    api.get<Category[]>("/admin/categories"),
    api.get<Brand[]>("/admin/brands"),
    api.get<Settings>("/admin/settings"),
  ]);
  return <ProductForm categories={categories} brands={brands} product={product} gstRates={settings.gstRatesBps} />;
}

async function ProductSearchTags({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tags = await api.get<SearchTags>(`/admin/products/${id}/search-tags`);
  return <SearchTagsPanel initial={tags} save={saveSearchTags.bind(null, id)} regenerate={regenerateSearchTags.bind(null, id)} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SearchTagsPanel } from "@/components/products/search-tags-panel";
import { VendorProductPhotos } from "@/components/vendor/vendor-product-photos";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/server/api";
import type { ProductDetail, SearchTags } from "@/lib/types";
import { regenerateProductSearchTags, saveProductSearchTags, saveVendorProductPhotos } from "../../actions";

export const metadata: Metadata = { title: "Product photos and search tags" };

export default function VendorProductTagsPage({ params }: PageProps<"/vendor/stock/products/[id]">) {
  return (
    <>
      <PageHeader title="Photos and search tags" description="Photos shoppers see, and words they type to find this product in every language. You can edit products your shop added." />
      <Suspense fallback={<TableSkeleton />}>
        <Tags params={params} />
      </Suspense>
    </>
  );
}

async function Tags({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tags = await api.get<SearchTags>(`/vendor/products/${id}/search-tags`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  // Only a product the shop created can change its photos; catalog products stay read-only here.
  const product = tags.canEdit ? await api.get<ProductDetail>(`/vendor/products/${id}`) : null;
  return (
    <div className="flex flex-col gap-6">
      {product ? <VendorProductPhotos initial={product.images.map((image) => image.url)} save={saveVendorProductPhotos.bind(null, id)} /> : null}
      <SearchTagsPanel initial={tags} save={saveProductSearchTags.bind(null, id)} regenerate={regenerateProductSearchTags.bind(null, id)} />
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SearchTagsPanel } from "@/components/products/search-tags-panel";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/server/api";
import type { SearchTags } from "@/lib/types";
import { regenerateProductSearchTags, saveProductSearchTags } from "../../actions";

export const metadata: Metadata = { title: "Search tags" };

export default function VendorProductTagsPage({ params }: PageProps<"/vendor/stock/products/[id]">) {
  return (
    <>
      <PageHeader title="Search tags" description="Words shoppers type to find this product, in every language. You can edit tags of products your shop added." />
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
  return <SearchTagsPanel initial={tags} save={saveProductSearchTags.bind(null, id)} regenerate={regenerateProductSearchTags.bind(null, id)} />;
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { ReturnTable } from "@/components/returns/return-table";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { ReturnRow } from "@/lib/returns";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Returns" };

export default function ReturnsPage({ searchParams }: PageProps<"/returns">) {
  return (
    <>
      <PageHeader title="Returns" description="Goods that customers bring back to shops. You can settle a return yourself; your login replaces the owner's PIN." />
      <Suspense fallback={<TableSkeleton />}>
        <ReturnsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ReturnsContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { status: param(params, "status"), vendorId: param(params, "vendorId") };
  const { items, meta } = await api.list<ReturnRow>("/admin/returns", { ...filters, page: pageParam(params), limit: 20 });
  return <ReturnTable basePath="/returns" items={items} meta={meta} params={params} filters={filters} showShop={true} />;
}

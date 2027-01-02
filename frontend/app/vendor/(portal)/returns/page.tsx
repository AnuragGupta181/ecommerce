import type { Metadata } from "next";
import { Suspense } from "react";
import { ReturnLookup } from "@/components/returns/return-lookup";
import { ReturnTable } from "@/components/returns/return-table";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { ReturnRow } from "@/lib/returns";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Returns" };

export default function ReturnsPage({ searchParams }: PageProps<"/vendor/returns">) {
  return (
    <>
      <PageHeader title="Returns" description="Customers bring goods of online orders back here. Check the item first, then give a new one, give the money back, or refuse." />
      <div className="mb-6">
        <ReturnLookup />
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <ReturnsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ReturnsContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { status: param(params, "status") };
  const { items, meta } = await api.list<ReturnRow>("/vendor/returns", { ...filters, page: pageParam(params), limit: 20 });
  return <ReturnTable basePath="/vendor/returns" items={items} meta={meta} params={params} filters={filters} showShop={false} />;
}

import { Flag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResolveReport } from "@/components/customers/defaulter-controls";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";
import type { CustomerReport } from "@/lib/types";

export const metadata: Metadata = { title: "Customer reports" };

export default function CustomerReportsPage({ searchParams }: PageProps<"/customer-reports">) {
  return (
    <>
      <PageHeader title="Customer reports" description="Shops asking you to look at a customer. Only you can mark someone a defaulter." />
      <Suspense fallback={<TableSkeleton />}>
        <ReportsTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ReportsTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const status = param(params, "status") ?? "OPEN";
  const { items, meta } = await api.list<CustomerReport>("/admin/customer-reports", { status: status === "ALL" ? undefined : status, page: pageParam(params), limit: 20 });

  return (
    <Card>
      <FilterBar action="/customer-reports">
        <FilterSelect name="status" defaultValue={status}>
          <option value="OPEN">Open</option>
          <option value="RESOLVED">Resolved</option>
          <option value="ALL">All</option>
        </FilterSelect>
      </FilterBar>
      {items.length === 0 ? (
        <EmptyState icon={Flag} title={status === "OPEN" ? "No open reports" : "No reports"} />
      ) : (
        <>
          <Table minWidth={720}>
            <THead>
              <Th>Customer</Th>
              <Th>Shop</Th>
              <Th>Reason</Th>
              <Th>Reported</Th>
              <Th>Status</Th>
            </THead>
            <tbody>
              {items.map((report) => (
                <Tr key={report.id}>
                  <Td>
                    <Link href={`/customers/${report.user.id}`} className="font-semibold hover:underline">
                      {report.user.name}
                    </Link>
                    <p className="text-xs text-ink-500">{report.user.phone ?? "no phone"}</p>
                    {report.user.isDefaulter ? <Badge tone="danger">Defaulter</Badge> : null}
                  </Td>
                  <Td>
                    <Link href={`/vendors/${report.vendor.id}`} className="hover:underline">
                      {report.vendor.shopName}
                    </Link>
                  </Td>
                  <Td className="max-w-72 text-ink-700">
                    {report.reason}
                    {report.orderId ? (
                      <Link href={`/orders/${report.orderId}`} className="block text-xs font-semibold text-brand-700 hover:underline">
                        View order
                      </Link>
                    ) : null}
                  </Td>
                  <Td className="text-ink-700">{formatDateTime(report.createdAt)}</Td>
                  <Td>
                    {report.status === "OPEN" ? (
                      <ResolveReport id={report.id} isDefaulter={report.user.isDefaulter} />
                    ) : (
                      <>
                        <Badge tone="neutral">Resolved</Badge>
                        {report.resolution ? <p className="mt-1 max-w-56 text-xs text-ink-500">{report.resolution}</p> : null}
                      </>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={meta} pathname="/customer-reports" params={params} />
        </>
      )}
    </Card>
  );
}

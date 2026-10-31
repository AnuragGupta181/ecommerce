import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TagBadges } from "@/components/customers/customer-tags";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect, SearchInput } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { formatCount, formatDate, formatINR } from "@/lib/format";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";
import { customerActivity } from "@/lib/status-tones";
import { CUSTOMER_ACTIVITIES, type CustomerActivity, type ShopCustomer } from "@/lib/types";

export const metadata: Metadata = { title: "Customers" };

export default function VendorCustomersPage({ searchParams }: PageProps<"/vendor/customers">) {
  return (
    <>
      <PageHeader title="Customers" description="Who buys from you online and at the counter (counter bills with a phone number). Tags update after every sale and each night." />
      <Suspense fallback={<TableSkeleton />}>
        <CustomersTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CustomersTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: param(params, "q"), activity: param(params, "activity"), vip: param(params, "vip") };
  const { items, meta } = await api.list<ShopCustomer>("/vendor/customers", { ...filters, page: pageParam(params), limit: 25 });
  const counts = ((meta as { counts?: Partial<Record<CustomerActivity, number>> }).counts ?? {}) as Partial<Record<CustomerActivity, number>>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {CUSTOMER_ACTIVITIES.map((activity) => {
          const selected = filters.activity === activity;
          return (
            <Link
              key={activity}
              href={selected ? "/vendor/customers" : `/vendor/customers?activity=${activity}`}
              title={customerActivity[activity].hint}
              className={`rounded-control border px-3 py-2 ${selected ? "border-brand-500 bg-brand-50" : "border-line bg-surface hover:bg-brand-50"}`}
            >
              <span className="block text-xs text-ink-500">{customerActivity[activity].label}</span>
              <span className="text-lg font-bold tabular">{formatCount(counts[activity] ?? 0)}</span>
            </Link>
          );
        })}
      </div>
      <Card>
        <FilterBar action="/vendor/customers">
          <SearchInput name="q" defaultValue={filters.q} placeholder="Name or phone" />
          <FilterSelect name="activity" defaultValue={filters.activity ?? ""}>
            <option value="">Any activity</option>
            {CUSTOMER_ACTIVITIES.map((activity) => (
              <option key={activity} value={activity}>
                {customerActivity[activity].label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect name="vip" defaultValue={filters.vip ?? ""}>
            <option value="">Everyone</option>
            <option value="true">VIP only</option>
          </FilterSelect>
        </FilterBar>
        {items.length === 0 ? (
          <EmptyState icon={Users} title="No customers here yet" description="Customers appear after an online order or a counter bill with their phone number." />
        ) : (
          <>
            <Table minWidth={720}>
              <THead>
                <Th>Customer</Th>
                <Th>Tags</Th>
                <Th align="right">Visits (30 days)</Th>
                <Th align="right">Spent (90 days)</Th>
                <Th>Last bought</Th>
                <Th>Customer since</Th>
              </THead>
              <tbody>
                {items.map((customer) => (
                  <Tr key={customer.id}>
                    <Td>
                      <p className="font-semibold">{customer.name ?? "Walk-in"}</p>
                      <p className="text-xs text-ink-500">
                        {customer.phone ?? "no phone"}
                        {customer.userId ? "" : " · no app account"}
                      </p>
                    </Td>
                    <Td>
                      <span className="flex flex-wrap gap-1">
                        <TagBadges tags={customer} />
                        {customer.member ? <Badge tone="brand">Member</Badge> : null}
                        {customer.payLater ? <Badge tone="danger">Prepaid only</Badge> : null}
                      </span>
                    </Td>
                    <Td numeric>{formatCount(customer.days30)}</Td>
                    <Td numeric>{formatINR(customer.spend90)}</Td>
                    <Td className="text-ink-700">{formatDate(customer.lastAt)}</Td>
                    <Td className="text-ink-700">{formatDate(customer.firstAt)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={meta} pathname="/vendor/customers" params={params} />
          </>
        )}
      </Card>
    </div>
  );
}

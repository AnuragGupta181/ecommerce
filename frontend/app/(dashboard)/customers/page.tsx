import { Users } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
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
import { CUSTOMER_ACTIVITIES, type CustomerRow } from "@/lib/types";
import { TagBadges } from "@/components/customers/customer-tags";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  return (
    <>
      <PageHeader title="Customers" description="Accounts, order history and coin balances" />
      <Suspense fallback={<TableSkeleton />}>
        <CustomersTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CustomersTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: param(params, "q"), blocked: param(params, "blocked"), risk: param(params, "risk"), activity: param(params, "activity") };
  const { items, meta } = await api.list<CustomerRow>("/admin/customers", { ...filters, page: pageParam(params), limit: 20 });
  // "Now" is request time: io() moves the clock read out of the prerender (cacheComponents).
  await io();
  const now = new Date().toISOString();

  return (
    <Card>
      <FilterBar action="/customers">
        <SearchInput name="q" defaultValue={filters.q} placeholder="Name, email or phone" />
        <FilterSelect name="blocked" defaultValue={filters.blocked ?? ""}>
          <option value="">All customers</option>
          <option value="false">Active</option>
          <option value="true">Blocked</option>
        </FilterSelect>
        <FilterSelect name="activity" defaultValue={filters.activity ?? ""}>
          <option value="">Any activity</option>
          {CUSTOMER_ACTIVITIES.map((activity) => (
            <option key={activity} value={activity}>
              {customerActivity[activity].label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect name="risk" defaultValue={filters.risk ?? ""}>
          <option value="">Any COD status</option>
          <option value="cod_off">COD paused</option>
          <option value="defaulter">Defaulters</option>
        </FilterSelect>
      </FilterBar>
      {items.length === 0 ? (
        <EmptyState icon={Users} title="No customers found" />
      ) : (
        <>
          <Table>
            <THead>
              <Th>Customer</Th>
              <Th>Phone</Th>
              <Th align="right">Orders</Th>
              <Th align="right">Spent</Th>
              <Th align="right">Coins</Th>
              <Th>Joined</Th>
              <Th>Status</Th>
            </THead>
            <tbody>
              {items.map((customer) => (
                <Tr key={customer.id}>
                  <Td>
                    <Link href={`/customers/${customer.id}`} className="font-semibold hover:underline">
                      {customer.name}
                    </Link>
                    <p className="text-xs text-ink-500">{customer.email}</p>
                  </Td>
                  <Td>{customer.phone ?? "—"}</Td>
                  <Td numeric>{formatCount(customer.orderCount)}</Td>
                  <Td numeric>{formatINR(customer.totalSpent)}</Td>
                  <Td numeric className="text-brand-700">
                    {formatCount(customer.coinBalance)}
                  </Td>
                  <Td className="text-ink-700">{formatDate(customer.createdAt)}</Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      {customer.isBlocked ? <Badge tone="danger">Blocked</Badge> : null}
                      <TagBadges tags={customer.tags} empty={<Badge>No purchases</Badge>} />
                      {customer.isDefaulter ? <Badge tone="danger">Defaulter</Badge> : customer.codBlockedUntil && customer.codBlockedUntil > now ? <Badge tone="warning">COD paused</Badge> : null}
                    </span>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={meta} pathname="/customers" params={params} />
        </>
      )}
    </Card>
  );
}

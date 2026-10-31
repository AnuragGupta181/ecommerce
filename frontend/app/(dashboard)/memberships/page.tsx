import { BadgeIndianRupee } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect, SearchInput } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TableSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { formatCount, formatDate, formatINR } from "@/lib/format";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";
import type { Membership, MembershipsMeta } from "@/lib/types";

export const metadata: Metadata = { title: "Memberships" };

export default function AdminMembershipsPage({ searchParams }: PageProps<"/memberships">) {
  return (
    <>
      <PageHeader title="Memberships" description="Shop memberships across the marketplace, read-only. Each shop holds its own members' deposits." />
      <Suspense fallback={<TableSkeleton />}>
        <MembershipsTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MembershipsTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: param(params, "q"), status: param(params, "status"), vendorId: param(params, "vendorId") };
  const { items, meta } = await api.list<Membership>("/admin/memberships", { ...filters, page: pageParam(params), limit: 25 });
  const held = (meta as unknown as MembershipsMeta).held;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Open memberships" value={formatCount(held.members)} />
        <StatCard label="Deposits shops hold" value={formatINR(held.deposits)} />
        <StatCard label="Bonus promised" value={formatINR(held.bonuses)} />
      </div>
      <Card>
        <FilterBar action="/memberships">
          <SearchInput name="q" defaultValue={filters.q} placeholder="Phone or name" />
          <FilterSelect name="status" defaultValue={filters.status ?? ""}>
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="EXPIRED">Ended, deposit left</option>
            <option value="CLOSED">Closed</option>
          </FilterSelect>
        </FilterBar>
        {items.length === 0 ? (
          <EmptyState icon={BadgeIndianRupee} title="No memberships" />
        ) : (
          <>
            <Table minWidth={640}>
              <THead>
                <Th>Member</Th>
                <Th>Shop</Th>
                <Th>Plan</Th>
                <Th align="right">Deposit</Th>
                <Th align="right">Bonus</Th>
                <Th>Ends</Th>
              </THead>
              <tbody>
                {items.map((membership) => (
                  <Tr key={membership.id}>
                    <Td>
                      <p className="font-semibold">{membership.name ?? membership.phone}</p>
                      <p className="text-xs text-ink-500">
                        {membership.phone} {membership.status !== "ACTIVE" ? <Badge>{membership.status === "EXPIRED" ? "Ended" : "Closed"}</Badge> : null}
                      </p>
                    </Td>
                    <Td>
                      {membership.vendor ? (
                        <Link href={`/vendors/${membership.vendor.id}`} className="hover:underline">
                          {membership.vendor.shopName}
                        </Link>
                      ) : null}
                    </Td>
                    <Td>{membership.plan.name}</Td>
                    <Td numeric>{formatINR(membership.depositBalance)}</Td>
                    <Td numeric>{formatINR(membership.bonusBalance)}</Td>
                    <Td className="text-ink-700">{formatDate(membership.endsAt)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={meta} pathname="/memberships" params={params} />
          </>
        )}
      </Card>
    </div>
  );
}

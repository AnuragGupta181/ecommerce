import { BadgeIndianRupee } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlanButton, SellMembershipButton } from "@/components/vendor/membership-forms";
import { MembershipRequests } from "@/components/vendor/membership-requests";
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
import type { Branch } from "@/lib/marketplace-types";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";
import type { Membership, MembershipPlan, MembershipPurchase, MembershipsMeta } from "@/lib/types";

export const metadata: Metadata = { title: "Memberships" };

const STATUS_TONE = { ACTIVE: "success", EXPIRED: "warning", CLOSED: "neutral" } as const;

export default function MembershipsPage({ searchParams }: PageProps<"/vendor/memberships">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <MembershipsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MembershipsContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: param(params, "q"), status: param(params, "status") };
  const [plans, branches, { items, meta }, requests] = await Promise.all([
    api.get<MembershipPlan[]>("/vendor/membership-plans"),
    api.get<Branch[]>("/vendor/branches"),
    api.list<Membership>("/vendor/memberships", { ...filters, page: pageParam(params), limit: 20 }),
    api.list<MembershipPurchase>("/vendor/membership-purchases", { limit: 50 }),
  ]);
  const held = (meta as unknown as MembershipsMeta).held;
  const counters = branches.map((branch) => ({ id: branch.id, name: branch.name }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Memberships"
        description="Customers pay in once and spend it at your shop over the year. The deposit is theirs and refundable; the bonus is yours and expires."
        actions={<SellMembershipButton plans={plans} branches={counters} />}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Members" value={formatCount(held.members)} />
        <StatCard label="Deposits you hold" value={formatINR(held.deposits)} footnote="Customers' money, refundable on request" />
        <StatCard label="Bonus promised" value={formatINR(held.bonuses)} footnote="Expires with each membership" />
      </div>

      {requests.items.length ? (
        <Card title={`Requests from the app (${requests.items.length})`}>
          <MembershipRequests requests={requests.items} />
        </Card>
      ) : null}

      <Card title="Plans" actions={<PlanButton />}>
        {plans.length === 0 ? (
          <p className="p-5 text-ink-500">No plans yet. The owner creates one, for example Gold: pay ₹10,000, get ₹1,000 bonus for a year.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {plans.map((plan) => (
              <li key={plan.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span>
                  <span className="font-semibold">{plan.name}</span> {plan.isActive ? null : <Badge>Not on sale</Badge>}
                  <span className="block text-ink-700">
                    Pays {formatINR(plan.deposit)}, gets {formatINR(plan.bonus)} bonus, for {plan.durationDays} days
                  </span>
                </span>
                <PlanButton plan={plan} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <FilterBar action="/vendor/memberships">
          <SearchInput name="q" defaultValue={filters.q} placeholder="Phone or name" />
          <FilterSelect name="status" defaultValue={filters.status ?? ""}>
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="EXPIRED">Ended, deposit left</option>
            <option value="CLOSED">Closed</option>
          </FilterSelect>
        </FilterBar>
        {items.length === 0 ? (
          <EmptyState icon={BadgeIndianRupee} title="No members yet" />
        ) : (
          <>
            <Table minWidth={640}>
              <THead>
                <Th>Member</Th>
                <Th>Plan</Th>
                <Th align="right">Deposit</Th>
                <Th align="right">Bonus</Th>
                <Th>Ends</Th>
                <Th>Status</Th>
              </THead>
              <tbody>
                {items.map((membership) => (
                  <Tr key={membership.id}>
                    <Td>
                      <Link href={`/vendor/memberships/${membership.id}`} className="font-semibold hover:underline">
                        {membership.name ?? membership.phone}
                      </Link>
                      {membership.name ? <p className="text-xs text-ink-500">{membership.phone}</p> : null}
                    </Td>
                    <Td>{membership.plan.name}</Td>
                    <Td numeric>{formatINR(membership.depositBalance)}</Td>
                    <Td numeric>{formatINR(membership.bonusBalance)}</Td>
                    <Td className="text-ink-700">{formatDate(membership.endsAt)}</Td>
                    <Td>
                      <Badge tone={STATUS_TONE[membership.status]}>{membership.status === "EXPIRED" ? "Ended" : membership.status === "ACTIVE" ? "Active" : "Closed"}</Badge>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={meta} pathname="/vendor/memberships" params={params} />
          </>
        )}
      </Card>
    </div>
  );
}

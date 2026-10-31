import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RefundMembershipButton } from "@/components/vendor/membership-forms";
import { Card } from "@/components/ui/card";
import { TableSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { formatDate, formatDateTime, formatINR, titleCase } from "@/lib/format";
import type { Branch } from "@/lib/marketplace-types";
import { ApiError, api } from "@/lib/server/api";
import type { Membership } from "@/lib/types";

export const metadata: Metadata = { title: "Membership" };

const signed = (paise: number) => (paise === 0 ? "—" : `${paise > 0 ? "+" : "−"}${formatINR(Math.abs(paise))}`);

export default function MembershipPage({ params }: PageProps<"/vendor/memberships/[id]">) {
  return (
    <>
      <Link href="/vendor/memberships" className="mb-4 inline-flex items-center gap-1.5 font-semibold text-ink-500 hover:text-ink-900">
        <ArrowLeft size={16} /> Memberships
      </Link>
      <Suspense fallback={<TableSkeleton />}>
        <MembershipContent params={params} />
      </Suspense>
    </>
  );
}

async function MembershipContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [membership, branches] = await Promise.all([
    api.get<Membership>(`/vendor/memberships/${id}`).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    }),
    api.get<Branch[]>("/vendor/branches"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold">{membership.name ?? membership.phone}</h1>
          <p className="text-ink-500">
            {membership.phone} · {membership.plan.name} · {membership.status === "CLOSED" ? "closed" : `ends ${formatDate(membership.endsAt)}`}
          </p>
        </div>
        {membership.status !== "CLOSED" ? (
          <RefundMembershipButton id={membership.id} deposit={membership.depositBalance} bonus={membership.bonusBalance} branches={branches.map((branch) => ({ id: branch.id, name: branch.name }))} />
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Deposit left" value={formatINR(membership.depositBalance)} footnote="The customer's money" />
        <StatCard label="Bonus left" value={formatINR(membership.bonusBalance)} footnote={membership.status === "ACTIVE" ? `Expires ${formatDate(membership.endsAt)}` : "Expired"} />
      </div>
      <Card title="History">
        <Table minWidth={560}>
          <THead>
            <Th>When</Th>
            <Th>What</Th>
            <Th align="right">Deposit</Th>
            <Th align="right">Bonus</Th>
            <Th align="right">Balance after</Th>
          </THead>
          <tbody>
            {(membership.entries ?? []).map((entry) => (
              <Tr key={entry.id}>
                <Td className="text-ink-700">{formatDateTime(entry.createdAt)}</Td>
                <Td>
                  {titleCase(entry.type)}
                  {entry.mode ? ` · ${titleCase(entry.mode)}` : ""}
                  {entry.note ? <p className="text-xs text-ink-500">{entry.note}</p> : null}
                </Td>
                <Td numeric>{signed(entry.depositDelta)}</Td>
                <Td numeric>{signed(entry.bonusDelta)}</Td>
                <Td numeric>{formatINR(entry.depositAfter + entry.bonusAfter)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}

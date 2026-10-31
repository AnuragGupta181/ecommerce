import { SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ReindexButton } from "@/components/products/reindex-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { formatCount } from "@/lib/format";
import { api } from "@/lib/server/api";
import type { SearchStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <>
      <PageHeader title="Search" description="Search index, generated tags and what shoppers could not find" actions={<ReindexButton />} />
      <Suspense fallback={<TableSkeleton />}>
        <SearchOverview />
      </Suspense>
    </>
  );
}

async function SearchOverview() {
  const status = await api.get<SearchStatus>("/admin/search/status");
  const { index, ai, profiles } = status;
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Search index"
          value={<Badge tone={index.ok ? "success" : "danger"}>{index.driver === "off" ? "Not configured" : index.ok ? "Online" : "Down"}</Badge>}
          footnote={index.ok ? `${index.driver}, ${index.latencyMs} ms` : "Search uses the database meanwhile"}
        />
        <StatCard label="Tags ready" value={formatCount(profiles.READY)} footnote={ai.tags ? "AI tagging on" : "AI tagging off (no AI_TAG_CHAIN)"} />
        <StatCard
          label="Tags pending"
          value={<Link href="/products?tagStatus=pending" className="hover:underline">{formatCount(profiles.PENDING)}</Link>}
          footnote="Tagged on save and by the daily job"
        />
        <StatCard
          label="Tags failed"
          value={<Link href="/products?tagStatus=failed" className="hover:underline">{formatCount(profiles.FAILED)}</Link>}
          footnote={profiles.gaveUp ? `${profiles.gaveUp} stopped retrying; regenerate by hand` : "Retried automatically"}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Searches with no results (7 days)" className="lg:col-span-2">
          {status.zeroResults.length === 0 ? (
            <EmptyState icon={SearchX} title="Every search found something" description="Searches that find nothing show up here, so you know which tags to add." />
          ) : (
            <Table>
              <THead>
                <Th>Search</Th>
                <Th align="right">Times</Th>
              </THead>
              <tbody>
                {status.zeroResults.map((row) => (
                  <Tr key={row.term}>
                    <Td>
                      <Link href={`/products?q=${encodeURIComponent(row.term)}`} className="font-semibold hover:underline">
                        {row.term}
                      </Link>
                    </Td>
                    <Td numeric>{formatCount(row.count)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card title="Trending (7 days)">
          {status.trending.length === 0 ? (
            <p className="text-sm text-ink-500">No searches yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {status.trending.map((term) => (
                <Badge key={term}>{term}</Badge>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

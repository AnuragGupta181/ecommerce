import { Boxes, PackagePlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect, SearchInput } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TableSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { Thumb } from "@/components/ui/thumb";
import { BatchesButton } from "@/components/vendor/batch-dialog";
import { AddFromCatalogButton, ListingEditButton, StockAdjustButton } from "@/components/vendor/listing-dialogs";
import { expiryBadge } from "@/lib/batch-dates";
import { formatCount, formatDate, formatINR, formatQuantity } from "@/lib/format";
import type { Branch, ExpiringBatch, Listing, ListingSummary } from "@/lib/marketplace-types";
import { batchStatus } from "@/lib/status-tones";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Products & stock" };

const statusBadge = { in: { tone: "success", label: "In stock" }, low: { tone: "warning", label: "Low" }, out: { tone: "danger", label: "Out" } } as const;

export default function VendorStockPage({ searchParams }: PageProps<"/vendor/stock">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <StockContent searchParams={searchParams} />
    </Suspense>
  );
}

async function StockContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: param(params, "q"), branchId: param(params, "branchId"), status: param(params, "status") ?? "all" };
  const [{ items, meta }, summary, branches, expiring] = await Promise.all([
    api.list<Listing>("/vendor/listings", { ...filters, page: pageParam(params), limit: 25 }),
    api.get<ListingSummary>("/vendor/listings/summary", { branchId: filters.branchId }),
    api.get<Branch[]>("/vendor/branches"),
    api.get<ExpiringBatch[]>("/vendor/listings/expiring", { branchId: filters.branchId }),
  ]);
  const branchOptions = branches.map((branch) => ({ id: branch.id, name: branch.name }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Products & stock"
        description="Your prices and stock per shop. Every change is logged."
        actions={
          <>
            <ButtonLink href="/vendor/stock/new" variant="outline">
              <PackagePlus size={16} /> New product
            </ButtonLink>
            <AddFromCatalogButton branches={branchOptions} />
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard
          label="Units in stock"
          value={formatCount(summary.totalUnits)}
          footnote={[summary.looseGrams > 0 ? `+ ${formatQuantity(summary.looseGrams, "WEIGHT")} loose` : "", summary.heldUnits > 0 ? `${formatCount(summary.heldUnits)} on hold` : ""].filter(Boolean).join(" · ") || undefined}
        />
        <StatCard label="Stock value" value={formatINR(summary.stockValue)} footnote="at batch cost, held stock included" />
        <StatCard label="Low stock" value={formatCount(summary.lowStock)} />
        <StatCard label="Out of stock" value={formatCount(summary.outOfStock)} />
      </div>
      {expiring.length > 0 ? <ExpiringCard rows={expiring} multiBranch={branches.length > 1} /> : null}
      <Card>
        <FilterBar action="/vendor/stock">
          <SearchInput name="q" defaultValue={filters.q} placeholder="Search product, SKU or variant" />
          {branches.length > 1 ? (
            <FilterSelect name="branchId" defaultValue={filters.branchId ?? ""}>
              <option value="">All branches</option>
              {branchOptions.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </FilterSelect>
          ) : null}
          <FilterSelect name="status" defaultValue={filters.status}>
            <option value="all">All stock levels</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </FilterSelect>
        </FilterBar>
        {items.length === 0 ? (
          <EmptyState icon={Boxes} title="Nothing here yet" description="Add products from the GroLo catalog or create your own." />
        ) : (
          <>
            <Table minWidth={960}>
              <THead>
                <Th>Product</Th>
                <Th align="right">Price</Th>
                <Th align="right">Cost</Th>
                <Th align="right">Stock</Th>
                <Th>Status</Th>
                <Th />
              </THead>
              <tbody>
                {items.map((row) => (
                  <Tr key={row.id}>
                    <Td>
                      <span className="flex items-center gap-3">
                        <Thumb src={row.product.imageUrl} alt={row.product.name} size={36} />
                        <span className="min-w-0">
                          <Link href={`/vendor/stock/products/${row.product.id}`} className="line-clamp-1 font-semibold hover:underline" title="Photos and search tags">
                            {row.product.name}
                          </Link>
                          <span className="text-xs text-ink-500">
                            {row.variant.label} · {row.variant.sku}
                            {row.variant.unit === "WEIGHT" ? " · loose, per kg, counter only" : ""}
                            {branches.length > 1 ? ` · ${row.branch.name}` : ""}
                            {!row.isAvailable ? " · hidden" : ""}
                          </span>
                        </span>
                      </span>
                    </Td>
                    <Td numeric>
                      {formatINR(row.price)}
                      {row.mrp > row.price ? <s className="block text-xs text-ink-500">{formatINR(row.mrp)}</s> : null}
                      {row.offer ? (
                        <span className="block text-xs font-semibold text-brand-700">
                          Now {formatINR(row.offer.price)} · {formatCount(row.offer.quantity)} units
                        </span>
                      ) : null}
                    </Td>
                    <Td numeric className="text-ink-500">
                      {row.costPrice != null ? formatINR(row.costPrice) : "—"}
                    </Td>
                    <Td numeric>
                      <span className="text-base font-bold">{formatQuantity(row.stock, row.variant.unit)}</span>
                      <span className="block text-xs text-ink-500">alert at {row.lowStockThreshold}</span>
                    </Td>
                    <Td>
                      <Badge tone={statusBadge[row.status].tone}>{statusBadge[row.status].label}</Badge>
                    </Td>
                    <Td align="right">
                      <div className="flex justify-end gap-2">
                        <BatchesButton listing={row} />
                        <StockAdjustButton listing={row} />
                        <ListingEditButton listing={row} />
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={meta} pathname="/vendor/stock" params={params} />
          </>
        )}
      </Card>
    </div>
  );
}

/** Batches inside the shop's alert window: sell them first, put an offer on them, or write them off. */
function ExpiringCard({ rows, multiBranch }: { rows: ExpiringBatch[]; multiBranch: boolean }) {
  const shown = rows.slice(0, 8);
  return (
    <Card title="Expiring soon" actions={<span className="text-xs text-ink-500">Sell these first or put an offer on them from Batches</span>}>
      <ul className="flex flex-col divide-y divide-line px-5">
        {shown.map((row) => {
          const badge = expiryBadge(row.expiryDate, Number.MAX_SAFE_INTEGER);
          return (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="font-semibold">{row.product}</span>
                <span className="block text-xs text-ink-500">
                  {row.batchNo ? `Batch ${row.batchNo} · ` : ""}
                  {row.qtyLeft} units · expires {row.expiryDate ? formatDate(row.expiryDate) : ""}
                  {multiBranch ? ` · ${row.branch.name}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {row.status !== "ACTIVE" ? <Badge tone={batchStatus[row.status].tone}>{batchStatus[row.status].label}</Badge> : null}
                {row.salePrice !== null ? <Badge tone="brand">Offer {formatINR(row.salePrice)}</Badge> : null}
                {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
              </span>
            </li>
          );
        })}
      </ul>
      {rows.length > shown.length ? <p className="px-5 pb-3 text-xs text-ink-500">and {rows.length - shown.length} more</p> : null}
    </Card>
  );
}


import { FileText, Receipt, ScanLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { controlClass } from "@/components/ui/field";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TableSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { CounterBillButton } from "@/components/vendor/counter-bill-form";
import { todayIST } from "@/lib/batch-dates";
import { downloadHref } from "@/lib/download-href";
import { formatDateTime, formatINR, formatQuantity, titleCase } from "@/lib/format";
import type { Branch, CounterSaleRow, PosSummary } from "@/lib/marketplace-types";
import { pageParam, param, type SearchParams } from "@/lib/search-params";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Counter bills" };

export default function CounterPage({ searchParams }: PageProps<"/vendor/counter">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <CounterContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CounterContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  // "Today" changes every render, so the clock is read at request time, never while prerendering.
  await connection();
  const today = todayIST();
  const filters = { from: param(params, "from"), to: param(params, "to"), q: param(params, "q") };
  const period = { from: filters.from ?? today, to: filters.to ?? filters.from ?? today };
  const [{ items, meta }, branches, summary] = await Promise.all([
    api.list<CounterSaleRow>("/vendor/counter-sales", { ...filters, page: pageParam(params), limit: 20 }),
    api.get<Branch[]>("/vendor/branches"),
    api.get<PosSummary>("/vendor/pos/summary", period),
  ]);
  const paid = summary.counter.byPayment;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Counter bills"
        description="Sales at your shop counter. Stock leaves the same way as an online order."
        actions={
          <>
            <CounterBillButton branches={branches.map((branch) => ({ id: branch.id, name: branch.name }))} />
            <ButtonLink href="/vendor/pos">
              <ScanLine size={16} /> Open counter (POS)
            </ButtonLink>
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label={period.from === period.to ? (period.from === today ? "Counter sales today" : `Counter sales ${period.from}`) : "Counter sales"} value={formatINR(summary.netSales)} footnote={`${summary.counter.bills} bills · after ${formatINR(summary.returns.refunded)} returns`} />
        <StatCard label="Cash · UPI" value={`${formatINR(paid.CASH ?? 0)} · ${formatINR(paid.UPI ?? 0)}`} footnote={[paid.COINS ? `+ ${formatINR(paid.COINS)} coins (paid back in payout)` : null, paid.MEMBERSHIP ? `+ ${formatINR(paid.MEMBERSHIP)} from memberships` : null].filter(Boolean).join(" · ") || undefined} />
        <StatCard label="Discounts given" value={formatINR(summary.counter.discounts)} footnote={summary.counter.gst ? `GST collected ${formatINR(summary.counter.gst - summary.returns.gst)}` : undefined} />
        <StatCard label="Online · pickups" value={`${formatINR(summary.online.value)} · ${formatINR(summary.pickups.value)}`} footnote={`${summary.online.count} delivered · ${summary.pickups.count} picked up`} />
      </div>
      {summary.topItems.length ? (
        <Card title="Top counter items">
          <ul className="flex flex-col divide-y divide-line px-5">
            {summary.topItems.map((row) => (
              <li key={row.product} className="flex justify-between py-2">
                <span>{row.product}</span>
                <span className="tabular text-ink-700">
                  {formatQuantity(row.quantity, row.unit)} · <span className="font-semibold text-ink-900">{formatINR(row.sales)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <Card
        title="GST report"
        actions={
          <form action="/vendor/download" className="flex items-center gap-2">
            <input type="hidden" name="path" value="/vendor/reports/gst" />
            <input type="month" name="month" defaultValue={today.slice(0, 7)} aria-label="Month" className={`${controlClass} w-auto`} />
            <button type="submit" className="h-10 rounded-control border border-line px-3 font-semibold hover:bg-brand-50">
              Download Excel
            </button>
          </form>
        }
      >
        <p className="px-5 py-3 text-sm text-ink-700">HSN-wise summary of counter sales less credit notes, the bill and credit-note registers, and online orders, for your accountant.</p>
      </Card>
      <Card>
        <FilterBar action="/vendor/counter">
          <input name="q" defaultValue={filters.q} placeholder="Bill number or phone" aria-label="Search bills" className={`${controlClass} w-56`} />
          <input type="date" name="from" defaultValue={filters.from} aria-label="From date" className={`${controlClass} w-auto`} />
          <input type="date" name="to" defaultValue={filters.to} aria-label="To date" className={`${controlClass} w-auto`} />
          <button type="submit" className="h-10 rounded-control border border-line px-3 font-semibold hover:bg-brand-50">
            Apply
          </button>
        </FilterBar>
        {items.length === 0 ? (
          <EmptyState icon={Receipt} title="No bills yet" description="Create a bill when a customer buys at the shop." />
        ) : (
          <>
            <Table minWidth={720}>
              <THead>
                <Th>Bill</Th>
                <Th>Customer</Th>
                <Th align="right">Items</Th>
                <Th align="right">Total</Th>
                <Th>Paid by</Th>
                <Th />
              </THead>
              <tbody>
                {items.map((sale) => (
                  <Tr key={sale.id}>
                    <Td>
                      <Link href={`/vendor/counter/${sale.id}`} className="font-semibold hover:underline">
                        {sale.number}
                      </Link>
                      <p className="text-xs text-ink-500">
                        {formatDateTime(sale.createdAt)}
                        {sale.offline ? " · billed offline" : ""}
                        {sale.returnedTotal ? ` · ${formatINR(sale.returnedTotal)} returned` : ""}
                      </p>
                    </Td>
                    <Td>
                      <p>{sale.customerName ?? "Walk-in"}</p>
                      {sale.customerPhone ? <p className="text-xs text-ink-500">{sale.customerPhone}</p> : null}
                    </Td>
                    <Td numeric>{sale.itemCount}</Td>
                    <Td numeric className="font-semibold">
                      {formatINR(sale.total)}
                    </Td>
                    <Td>{titleCase(sale.method)}</Td>
                    <Td align="right">
                      <span className="inline-flex items-center gap-3">
                        <a href={`/vendor/receipt/${sale.id}?print=1`} target="_blank" rel="noreferrer" className="text-xs font-semibold hover:underline">
                          80 mm
                        </a>
                        <a href={downloadHref("/vendor/download", `/documents/bill/${sale.id}`)} className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline">
                          <FileText size={14} /> PDF
                        </a>
                        <Link href={`/vendor/counter/${sale.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                          Return
                        </Link>
                      </span>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={meta} pathname="/vendor/counter" params={params} />
          </>
        )}
      </Card>
    </div>
  );
}

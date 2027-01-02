import { Undo2 } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination } from "@/components/ui/pagination";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { formatDateTime, formatINR } from "@/lib/format";
import { REFUND_MODE_LABEL, RETURN_REASON_LABEL, RETURN_WISH_LABEL, returnStatusView, type ReturnRow, type ReturnStatus } from "@/lib/returns";
import type { SearchParams } from "@/lib/search-params";
import type { PageMeta } from "@/lib/types";

const STATUSES = Object.keys(returnStatusView) as ReturnStatus[];

export function ReturnTable({ basePath, items, meta, params, filters, showShop }: { basePath: "/returns" | "/vendor/returns"; items: ReturnRow[]; meta: PageMeta; params: SearchParams; filters: { status?: string; vendorId?: string }; showShop: boolean }) {
  return (
    <Card>
      <FilterBar action={basePath}>
        {filters.vendorId ? <input type="hidden" name="vendorId" value={filters.vendorId} /> : null}
        <FilterSelect name="status" aria-label="Status" defaultValue={filters.status ?? ""}>
          <option value="">Any status</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {returnStatusView[status].label}
            </option>
          ))}
        </FilterSelect>
      </FilterBar>
      {items.length === 0 ? (
        <EmptyState icon={Undo2} title="No returns" description="Goods that customers bring back to the shop show up here." />
      ) : (
        <>
          <Table minWidth={860}>
            <THead>
              <Th>Order</Th>
              <Th>Customer</Th>
              {showShop ? <Th>Shop</Th> : null}
              <Th>Reason</Th>
              <Th>Come by</Th>
              <Th>Status</Th>
            </THead>
            <tbody>
              {items.map((row) => (
                <Tr key={row.id}>
                  <Td>
                    <Link href={`${basePath}/${row.id}`} className="font-semibold hover:underline">
                      {row.order.orderNumber}
                    </Link>
                    <p className="text-xs text-ink-500">
                      Asked {formatDateTime(row.createdAt)} · {row.itemCount} {row.itemCount === 1 ? "item" : "items"}
                    </p>
                  </Td>
                  <Td>
                    {row.order.user.name}
                    <p className="text-xs text-ink-500">{row.order.user.phone}</p>
                  </Td>
                  {showShop ? <Td>{row.vendor?.shopName ?? "-"}</Td> : null}
                  <Td>
                    {RETURN_REASON_LABEL[row.reason]}
                    <p className="text-xs text-ink-500">Wants: {RETURN_WISH_LABEL[row.wish].toLowerCase()}</p>
                  </Td>
                  <Td className="text-ink-700">{row.status === "OPEN" ? formatDateTime(row.expiresAt) : "-"}</Td>
                  <Td>
                    <Badge tone={returnStatusView[row.status].tone}>{returnStatusView[row.status].label}</Badge>
                    {row.status === "REFUNDED" ? (
                      <p className="mt-1 text-xs text-ink-500">
                        {formatINR(row.refundAmount)}
                        {row.refundMode ? ` · ${REFUND_MODE_LABEL[row.refundMode]}` : ""}
                      </p>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={meta} pathname={basePath} params={params} />
        </>
      )}
    </Card>
  );
}

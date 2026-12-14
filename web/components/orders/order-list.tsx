"use client";

import { Package } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { useOrders } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api-error";
import { formatDate, formatINR } from "@/lib/format";
import { ORDER_FILTERS, parseOrderFilter } from "@/lib/orders";
import { StatusBadge } from "./status";

/** The app's "My orders": filter chips (as links, so each view has a URL) and load-more paging. */
export function OrderList() {
  const filter = parseOrderFilter(useSearchParams().get("status"));
  const orders = useOrders(filter);
  const items = orders.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className="space-y-4">
      <nav aria-label="Filter orders">
        <ul className="flex flex-wrap gap-2">
          {ORDER_FILTERS.map((option) => (
            <li key={option.label}>
              <Link
                href={option.value ? `/orders?status=${option.value}` : "/orders"}
                aria-current={filter === option.value ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 font-semibold text-ink-soft hover:border-awning aria-[current=page]:border-awning aria-[current=page]:bg-awning aria-[current=page]:text-awning-ink"
              >
                {option.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {orders.isPending ? (
        <div role="status" aria-busy="true" aria-label="Loading orders" className="h-64 animate-pulse rounded-xl bg-cream" />
      ) : orders.isError ? (
        <ErrorBoard title="Your orders are out of reach" message={errorMessage(orders.error)} action={null} />
      ) : items.length === 0 ? (
        <EmptyShelf doodle="emptyOrders" title="No orders here" message="Orders you place will show up here.">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-awning px-5 font-semibold text-awning-ink hover:bg-awning-deep">
            <Package aria-hidden className="size-5" /> Start shopping
          </Link>
        </EmptyShelf>
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {items.map((order) => (
              <li key={order.id}>
                <Link href={`/orders/${order.id}`} data-testid="order-card" className="block rounded-xl border border-line bg-surface p-3 hover:border-awning sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={order.status} />
                    <span className="text-sm text-muted">{formatDate(order.deliveredAt ?? order.createdAt)}</span>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <span className="flex shrink-0 -space-x-3">
                      {order.items.slice(0, 3).map((line, index) => (
                        <span key={index} className="relative size-12 overflow-hidden rounded-xl border-2 border-surface bg-page ring-1 ring-line">
                          {line.imageUrl && <Image src={line.imageUrl} alt="" fill sizes="48px" className="object-contain p-0.5" />}
                        </span>
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{order.items[0]?.productName}</span>
                      <span className="block text-sm text-muted">
                        {order.itemCount > 1 ? `+${order.itemCount - 1} more · ` : ""}#{order.orderNumber}
                      </span>
                    </span>
                    <span className="font-display text-lg font-bold text-ink">{formatINR(order.payable)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {orders.hasNextPage && (
            <div className="flex justify-center">
              <button type="button" onClick={() => orders.fetchNextPage()} disabled={orders.isFetchingNextPage} className="min-h-11 rounded-xl border border-line px-5 font-semibold text-awning hover:bg-cream disabled:opacity-60">
                {orders.isFetchingNextPage ? "Loading…" : "Show more orders"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

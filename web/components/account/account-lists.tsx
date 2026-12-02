"use client";

import { Bell, Coins as CoinsIcon, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorBoard } from "@/components/ui/error-board";
import { useAddresses, useCoins, useDeleteAddress, useMarkAllRead, useNotifications } from "@/hooks/use-account";
import { errorMessage } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Address } from "@/lib/types";

const loading = (label: string) => <div role="status" aria-busy="true" aria-label={label} className="h-64 animate-pulse rounded-xl bg-cream" />;

export function AddressList() {
  const addresses = useAddresses();
  const remove = useDeleteAddress();
  const [deleting, setDeleting] = useState<Address | null>(null);
  if (addresses.isPending) return loading("Loading addresses");
  if (addresses.isError) return <ErrorBoard title="Your addresses are out of reach" message={errorMessage(addresses.error)} action={null} />;

  return (
    <div className="space-y-4">
      <Link href="/account/addresses/new" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-dashed border-awning px-4 font-semibold text-awning-deep hover:bg-cream">
        <Plus aria-hidden className="size-5" /> Add a new address
      </Link>
      {addresses.data.length === 0 ? (
        <EmptyShelf title="No saved addresses" message="Add one to check out faster." />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {addresses.data.map((address) => (
            <li key={address.id} data-testid="address-card" className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-cream px-2 py-0.5 text-sm font-semibold">{address.type.charAt(0) + address.type.slice(1).toLowerCase()}</span>
                {address.isDefault && <span className="text-sm font-semibold text-leaf">Default</span>}
              </div>
              <p className="mt-2 font-semibold">{address.name}</p>
              <p className="text-ink-soft">
                {[address.line1, address.line2, address.landmark].filter(Boolean).join(", ")}
                <br />
                {address.city}, {address.state} {address.pincode}
              </p>
              <p className="text-sm text-muted">{address.phone}</p>
              <div className="mt-3 flex gap-2">
                <Link href={`/account/addresses/${address.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream">
                  Edit<span className="sr-only"> {address.line1}</span>
                </Link>
                <button type="button" onClick={() => setDeleting(address)} className="min-h-11 rounded-xl px-4 font-semibold text-danger hover:bg-cream">
                  Delete<span className="sr-only"> {address.line1}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this address?"
        message={deleting ? `${deleting.line1}, ${deleting.city}` : ""}
        confirmLabel="Delete"
        destructive
        busy={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null);
              toast.success("Address deleted");
            },
            onError: (error) => toast.error("Couldn't delete", { description: errorMessage(error) }),
          })
        }
      />
    </div>
  );
}

export function CoinsHistory() {
  const coins = useCoins();
  if (coins.isPending) return loading("Loading coins");
  if (coins.isError) return <ErrorBoard title="Your coins are out of reach" message={errorMessage(coins.error)} action={null} />;
  const data = coins.data;
  return (
    <div className="space-y-4">
      <section aria-label="Balance" className="rounded-xl border border-line bg-surface p-4">
        <p className="text-sm text-muted">Available balance</p>
        <p className="font-display text-4xl font-bold text-awning-deep">{data.balance}</p>
        <p className="mt-1 text-sm text-ink-soft">
          1 coin = ₹1 off · {data.pending} pending from orders on the way · {data.lifetimeEarned} earned so far
        </p>
      </section>
      {data.history.length === 0 ? (
        <EmptyShelf title="No coin activity yet" message="Coins are credited when an order is delivered." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {data.history.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 px-4 py-3">
              <CoinsIcon aria-hidden className="size-5 shrink-0 text-awning" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold first-letter:uppercase">{entry.note ?? entry.type.replace(/_/g, " ").toLowerCase()}</p>
                <p className="text-sm text-muted">
                  {formatDate(entry.createdAt)}
                  {entry.orderNumber ? ` · Order ${entry.orderNumber}` : ""}
                </p>
              </div>
              <p className={`font-display text-lg font-bold ${entry.amount >= 0 ? "text-leaf" : "text-danger"}`}>{entry.amount >= 0 ? `+${entry.amount}` : entry.amount}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NotificationList() {
  const notifications = useNotifications();
  const markAll = useMarkAllRead();
  if (notifications.isPending) return loading("Loading notifications");
  if (notifications.isError) return <ErrorBoard title="Notifications are out of reach" message={errorMessage(notifications.error)} action={null} />;
  const hasUnread = notifications.data.some((item) => !item.readAt);
  return (
    <div className="space-y-4">
      {hasUnread && (
        <button type="button" onClick={() => markAll.mutate()} disabled={markAll.isPending} className="min-h-11 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream">
          Mark all read
        </button>
      )}
      {notifications.data.length === 0 ? (
        <EmptyShelf title="You're all caught up" message="Order updates and offers will appear here." />
      ) : (
        <ul className="space-y-2">
          {notifications.data.map((item) => {
            const body = (
              <>
                <span className="flex items-start gap-3">
                  <Bell aria-hidden className="mt-1 size-5 shrink-0 text-awning" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {item.title}
                      {!item.readAt && <span className="ml-2 rounded-full bg-badge px-2 py-0.5 text-xs text-white">New</span>}
                    </span>
                    <span className="block text-ink-soft">{item.body}</span>
                    <span className="block text-sm text-muted">{formatDateTime(item.createdAt)}</span>
                  </span>
                </span>
              </>
            );
            const className = `block rounded-xl border p-4 ${item.readAt ? "border-line bg-surface" : "border-awning bg-cream"}`;
            return (
              <li key={item.id}>
                {item.data?.orderId ? (
                  <Link href={`/orders/${item.data.orderId}`} className={`${className} hover:border-awning`}>
                    {body}
                  </Link>
                ) : (
                  <div className={className}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}


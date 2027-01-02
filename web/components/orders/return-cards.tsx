"use client";

import { useState } from "react";
import { toast } from "sonner";
import { DirectionsLink } from "@/components/store/directions-link";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useCancelReturn } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api-error";
import { formatDistance } from "@/lib/geo";
import { returnOutcome } from "@/lib/returns";
import type { OrderDetail } from "@/lib/types";

const TONE = { good: "text-leaf", bad: "text-danger", moving: "text-ink" };

/** Every return of an order: the open one with its code and the way to the shop, then how the others ended. */
export function ReturnCards({ order }: { order: OrderDetail }) {
  const cancel = useCancelReturn();
  const [asking, setAsking] = useState(false);
  const shopName = order.vendor?.shopName ?? "The shop";
  const nameOf = (id: string) => order.items.find((item) => item.id === id)?.productName ?? "Item";

  return order.returns?.map((row) => {
    const outcome = returnOutcome(row, shopName);
    const distance = formatDistance(order.distanceKm);
    return (
      <section key={row.id} aria-label={outcome.title} className="rounded-xl border border-line bg-surface p-4">
        <h2 className={`font-display text-lg font-bold ${TONE[outcome.tone]}`}>{outcome.title}</h2>
        <p className="text-sm text-muted">{row.items.map((line) => `${line.quantity} × ${nameOf(line.orderItemId)}`).join(", ")}</p>
        {row.code && (
          <div className="my-3 rounded-xl border border-line bg-page px-4 py-3 text-center text-ink">
            <p className="text-sm">Show this code at the counter</p>
            <p className="font-display text-3xl font-bold tracking-[0.3em] text-awning" aria-label={`Return code ${row.code.split("").join(" ")}`}>
              {row.code}
            </p>
          </div>
        )}
        <p className="mt-2 text-ink-soft">{outcome.body}</p>
        {row.status === "OPEN" && (
          <>
            {order.shopCounter && (
              <p className="mt-2 text-ink-soft">
                {shopName}, {order.shopCounter.address}
                {distance ? ` (${distance} from your delivery address)` : ""}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <DirectionsLink point={order.shopCounter?.point} to={shopName} />
              <button type="button" onClick={() => setAsking(true)} className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold text-awning hover:bg-cream">
                Cancel return
              </button>
            </div>
            <ConfirmDialog
              open={asking}
              title="Cancel this return?"
              confirmLabel="Cancel return"
              cancelLabel="Keep it"
              busy={cancel.isPending}
              onCancel={() => setAsking(false)}
              message="You keep the item. You can ask again while there is time."
              onConfirm={() => cancel.mutate(order.id, { onSuccess: () => setAsking(false), onError: (error) => toast.error("Couldn't cancel", { description: errorMessage(error) }) })}
            />
          </>
        )}
      </section>
    );
  });
}

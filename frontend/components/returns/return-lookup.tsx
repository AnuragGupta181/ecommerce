"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { findReturn, openCounterReturn } from "@/app/vendor/(portal)/returns/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { Thumb } from "@/components/ui/thumb";
import { formatDateTime } from "@/lib/format";
import { RETURN_REASON_LABEL, RETURN_REASONS, RETURN_WISH_LABEL, ruleLabel, type ReturnLookup as Found, type ReturnReason, type ReturnWish } from "@/lib/returns";
import { useAction } from "@/lib/use-action";

/** The counter's first step: the customer's return code, or their order when they came without asking. */
export function ReturnLookup() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [orders, setOrders] = useState<Found["orders"] | null>(null);
  const { pending, run } = useAction();

  return (
    <Card title="A customer is here with a return">
      <div className="flex flex-col gap-4 p-5">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => findReturn(q.trim()), { onSuccess: (found) => (found.returnId ? router.push(`/vendor/returns/${found.returnId}`) : setOrders(found.orders)) });
          }}
        >
          <div className="min-w-64 flex-1">
            <Field label="Return code, order number or phone" htmlFor="return-q">
              <Input id="return-q" value={q} autoComplete="off" onChange={(event) => setQ(event.target.value)} />
            </Field>
          </div>
          <Button type="submit" pending={pending} disabled={q.trim().length < 4}>
            <Search size={14} /> Find
          </Button>
        </form>
        {orders?.length === 0 ? <p className="text-ink-500">Nothing found. Check the code, or search by the order number.</p> : null}
        {orders?.map((order) => <WalkIn key={order.id} order={order} />)}
      </div>
    </Card>
  );
}

function WalkIn({ order }: { order: Found["orders"][number] }) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState<ReturnReason>("DAMAGED");
  const [wish, setWish] = useState<ReturnWish>("REPLACEMENT");
  const { pending, run } = useAction();
  const items = Object.entries(quantities).flatMap(([orderItemId, quantity]) => (quantity > 0 ? [{ orderItemId, quantity }] : []));
  const canReturn = order.items.some((item) => item.returns.canReturn);

  return (
    <section className="flex flex-col gap-3 rounded-control border border-line p-4" aria-label={order.orderNumber}>
      <p>
        <span className="font-semibold">{order.orderNumber}</span>{" "}
        <span className="text-ink-500">
          {order.user.name}
          {order.deliveredAt ? ` · delivered ${formatDateTime(order.deliveredAt)}` : ""}
        </span>
      </p>
      {order.openReturnId ? (
        <ButtonLink href={`/vendor/returns/${order.openReturnId}`} size="sm" className="self-start">
          Open the return already asked for
        </ButtonLink>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <Thumb src={item.imageUrl} alt={item.productName} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 font-semibold">{item.productName}</span>
                  <span className="text-xs text-ink-500">
                    {item.variantLabel} · {item.quantity} bought · {ruleLabel(item.returns)}
                  </span>
                </span>
                {item.returns.canReturn ? (
                  <Select aria-label={`How many of ${item.productName}`} className="max-w-20" value={quantities[item.id] ?? 0} onChange={(event) => setQuantities({ ...quantities, [item.id]: Number(event.target.value) })}>
                    {Array.from({ length: item.returns.quantityLeft + 1 }, (_, count) => (
                      <option key={count} value={count}>
                        {count}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <span className="text-xs text-ink-500">{item.returns.quantityLeft === 0 ? "Already settled" : "Time is over"}</span>
                )}
              </li>
            ))}
          </ul>
          {canReturn ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Reason" htmlFor={`reason-${order.id}`}>
                <Select id={`reason-${order.id}`} value={reason} onChange={(event) => setReason(event.target.value as ReturnReason)}>
                  {RETURN_REASONS.map((value) => (
                    <option key={value} value={value}>
                      {RETURN_REASON_LABEL[value]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="The customer wants" htmlFor={`wish-${order.id}`}>
                <Select id={`wish-${order.id}`} value={wish} onChange={(event) => setWish(event.target.value as ReturnWish)}>
                  {(Object.keys(RETURN_WISH_LABEL) as ReturnWish[]).map((value) => (
                    <option key={value} value={value}>
                      {RETURN_WISH_LABEL[value]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button className="self-end" pending={pending} disabled={items.length === 0} onClick={() => run(() => openCounterReturn({ orderId: order.id, items, reason, wish }), { onSuccess: ({ id }) => router.push(`/vendor/returns/${id}`) })}>
                Start the return
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

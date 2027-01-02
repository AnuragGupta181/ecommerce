"use client";

import { Camera } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { useRequestReturn } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api-error";
import { needsPhoto, RETURN_REASONS, WISH_LABEL, wishesFor, type ReturnReason, type ReturnWish } from "@/lib/returns";
import type { OrderDetail } from "@/lib/types";

const OPTION = "flex min-h-11 items-center gap-3 rounded-xl border border-line px-3 py-1.5 has-[:checked]:border-awning has-[:checked]:bg-cream has-[:disabled]:opacity-60";

/** What comes back, why, and what the shopper wants for it. The server checks every rule again. */
export function ReturnDialog({ order, open, onClose }: { order: OrderDetail; open: boolean; onClose: () => void }) {
  const items = order.items.filter((item) => item.returns?.canReturn);
  const [quantities, setQuantities] = useState<Record<string, number>>(items.length === 1 ? { [items[0].id]: 1 } : {});
  const [reason, setReason] = useState<ReturnReason>();
  const [wish, setWish] = useState<ReturnWish>();
  const [photo, setPhoto] = useState<File>();
  const [note, setNote] = useState("");
  const request = useRequestReturn();

  const chosen = items.filter((item) => quantities[item.id]);
  const policies = chosen.map((item) => item.returns!.policy);
  const wishes = reason ? wishesFor(policies, reason) : [];
  const finalWish = wishes.length === 1 ? wishes[0] : wish && wishes.includes(wish) ? wish : undefined;
  const ready = chosen.length > 0 && reason && finalWish && (!needsPhoto(reason) || photo);

  return (
    <Modal open={open} onClose={onClose} title="Return items" description={<>You bring them to {order.vendor?.shopName ?? "the shop"} within 2 days, and the shop checks them there.</>}>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          request.mutate(
            { id: order.id, photo, items: chosen.map((item) => ({ orderItemId: item.id, quantity: quantities[item.id] })), reason, wish: finalWish, note: note.trim() || undefined },
            {
              onSuccess: () => {
                toast.success("Return requested");
                onClose();
              },
            },
          );
        }}
      >
        <fieldset className="space-y-2">
          <legend className="mb-1.5 font-semibold">Which items?</legend>
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-2">
              <label className={`${OPTION} min-w-0 flex-1`}>
                <input type="checkbox" checked={!!quantities[item.id]} onChange={(event) => setQuantities({ ...quantities, [item.id]: event.target.checked ? 1 : 0 })} className="size-6 shrink-0 accent-awning" />
                <span className="line-clamp-2">{item.productName}</span>
              </label>
              {quantities[item.id] && item.returns!.quantityLeft > 1 ? (
                <select aria-label={`How many of ${item.productName}`} value={quantities[item.id]} onChange={(event) => setQuantities({ ...quantities, [item.id]: Number(event.target.value) })} className="min-h-11 rounded-xl border border-line bg-surface px-3">
                  {Array.from({ length: item.returns!.quantityLeft }, (_, index) => (
                    <option key={index + 1}>{index + 1}</option>
                  ))}
                </select>
              ) : null}
            </div>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-1.5 font-semibold">What is wrong?</legend>
          {RETURN_REASONS.map(({ value, label }) => {
            const allowed = wishesFor(policies, value).length > 0;
            return (
              <label key={value} className={OPTION}>
                <input type="radio" name="return-reason" checked={reason === value && allowed} disabled={!allowed} onChange={() => setReason(value)} className="size-6 shrink-0 accent-awning" />
                <span>
                  {label}
                  {!allowed && <span className="block text-sm text-ink-soft">Not possible for what you chose</span>}
                </span>
              </label>
            );
          })}
        </fieldset>

        {wishes.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-1.5 font-semibold">What would you like?</legend>
            {wishes.map((value) => (
              <label key={value} className={OPTION}>
                <input type="radio" name="return-wish" checked={finalWish === value} onChange={() => setWish(value)} className="size-6 shrink-0 accent-awning" />
                {WISH_LABEL[value]}
              </label>
            ))}
          </fieldset>
        )}

        {reason && reason !== "CHANGED_MIND" && (
          <div>
            <p className="font-semibold" id="return-photo-label">
              Photo of the item{needsPhoto(reason) ? "" : " (optional)"}
            </p>
            <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 font-semibold text-awning hover:bg-cream has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning">
              <Camera aria-hidden className="size-5 shrink-0" />
              <span className="min-w-0 truncate">{photo ? photo.name : "Take or choose a photo"}</span>
              <input type="file" accept="image/*" aria-labelledby="return-photo-label" onChange={(event) => setPhoto(event.target.files?.[0])} className="sr-only" />
            </label>
            {reason === "EXPIRED" && <p className="mt-1 text-sm text-ink-soft">Show the printed date if you have one.</p>}
          </div>
        )}

        <div>
          <label htmlFor="return-note" className="font-semibold">
            Anything else? (optional)
          </label>
          <textarea id="return-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} className="mt-1 w-full rounded-xl border border-line bg-page px-3 py-2 focus:border-awning" />
        </div>

        <p className="text-sm text-ink-soft">
          The shop&apos;s decision after checking is final.{" "}
          <Link href="/returns" className="font-semibold text-awning underline underline-offset-2">
            How returns work
          </Link>
        </p>
        {request.error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {errorMessage(request.error)}
          </p>
        )}
        <button type="submit" disabled={!ready || request.isPending} aria-busy={request.isPending} className="min-h-12 w-full rounded-xl bg-awning px-4 font-semibold text-awning-ink hover:bg-awning-deep disabled:opacity-50">
          {request.isPending ? "Sending…" : "Request return"}
        </button>
      </form>
    </Modal>
  );
}

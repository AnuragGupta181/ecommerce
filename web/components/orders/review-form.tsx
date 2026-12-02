"use client";

import { Star } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/ui/form";
import { useSubmitReview } from "@/hooks/use-orders";
import { errorMessage, fieldErrors } from "@/lib/api-error";

const LABELS = ["", "Very bad", "Bad", "Good", "Very good", "Excellent"];

/** Rate a delivered item. The API decides who may review; this just collects it. */
export function ReviewForm() {
  const params = useSearchParams();
  const router = useRouter();
  const productId = params.get("productId") ?? "";
  const name = params.get("name") ?? "this product";
  const imageUrl = params.get("imageUrl");
  const orderId = params.get("orderId");
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const submit = useSubmitReview();
  const errors = fieldErrors(submit.error);

  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!rating || !productId) return;
    submit.mutate(
      { productId, rating, title: title.trim() || undefined, comment: comment.trim() || undefined },
      {
        onSuccess: () => {
          toast.success("Thanks for your review");
          router.push(orderId && /^[A-Za-z0-9_-]+$/.test(orderId) ? `/orders/${orderId}` : "/orders");
        },
      },
    );
  };

  return (
    <form onSubmit={send} className="mx-auto max-w-xl space-y-5 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center gap-3">
        {imageUrl && /^https?:\/\//.test(imageUrl) && (
          <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-page">
            <Image src={imageUrl} alt="" fill sizes="64px" className="object-contain p-1" />
          </span>
        )}
        <p className="font-semibold text-ink">{name}</p>
      </div>
      <fieldset>
        <legend className="mb-2 font-display text-lg font-bold text-ink">Your rating</legend>
        <div className="flex justify-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="grid size-12 cursor-pointer place-items-center rounded-xl has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning">
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} className="sr-only" />
              <Star aria-hidden className={`size-9 ${value <= rating ? "text-awning" : "text-line"}`} fill={value <= rating ? "currentColor" : "none"} />
              <span className="sr-only">
                {value} star{value > 1 ? "s" : ""}, {LABELS[value]}
              </span>
            </label>
          ))}
        </div>
        <p aria-live="polite" className="mt-1 text-center text-ink-soft">
          {LABELS[rating] || "Choose a star to rate"}
        </p>
      </fieldset>
      <FormMessage ok={false} message={submit.error && Object.keys(errors).length === 0 ? errorMessage(submit.error) : undefined} />
      <div>
        <label htmlFor="review-title" className="font-semibold">
          Title <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="review-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className="mt-1 min-h-12 w-full rounded-xl border border-line bg-page px-3 focus:border-awning" aria-invalid={errors.title ? true : undefined} />
        {errors.title && <p className="mt-1 text-sm text-danger">{errors.title}</p>}
      </div>
      <div>
        <label htmlFor="review-comment" className="font-semibold">
          Your review <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea id="review-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={5} className="mt-1 w-full rounded-xl border border-line bg-page px-3 py-2 focus:border-awning" aria-invalid={errors.comment ? true : undefined} />
        {errors.comment && <p className="mt-1 text-sm text-danger">{errors.comment}</p>}
      </div>
      <button type="submit" disabled={!rating || submit.isPending} aria-busy={submit.isPending} className="min-h-12 w-full rounded-xl bg-awning px-4 font-display text-base font-bold text-awning-ink hover:bg-awning-deep disabled:opacity-50">
        {submit.isPending ? "Sending…" : "Submit review"}
      </button>
    </form>
  );
}

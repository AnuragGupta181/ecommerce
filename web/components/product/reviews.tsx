"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { SectionTitle } from "@/components/store/sections";
import { api } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { ProductDetail, ReviewItem } from "@/lib/types";

const SORTS = [
  { value: "recent", label: "Most recent" },
  { value: "rating_high", label: "Highest rated" },
  { value: "rating_low", label: "Lowest rated" },
] as const;

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`} role="img">
      {Array.from({ length: 5 }, (_, i) =>
        i < Math.round(rating) ? (
          <Image key={i} src="/icons/star-icons8.png" alt="" aria-hidden width={16} height={16} className="size-4" />
        ) : (
          <Star key={i} aria-hidden className="size-4 text-line" />
        ),
      )}
    </span>
  );
}

function ReviewRow({ review }: { review: ReviewItem }) {
  return (
    <li className="border-t border-line py-4 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars rating={review.rating} />
        {review.title && <p className="font-semibold">{review.title}</p>}
      </div>
      {review.comment && <p className="mt-1 text-ink-soft">{review.comment}</p>}
      <p className="mt-1 text-sm text-muted">
        {review.userName} · {formatDate(review.createdAt)}
      </p>
    </li>
  );
}

type ReviewPage = { data: (ReviewItem & { user?: { name: string } })[]; meta?: { page: number; totalPages: number } };

/** Rating summary, the top reviews from the page render, and the rest on demand. */
export function Reviews({ product }: { product: Pick<ProductDetail, "id" | "rating" | "topReviews"> }) {
  const [sort, setSort] = useState<(typeof SORTS)[number]["value"]>("recent");
  const [expanded, setExpanded] = useState(false);
  const more = useInfiniteQuery({
    queryKey: ["reviews", product.id, sort],
    enabled: expanded,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.page<ReviewItem & { user?: { name: string } }>("/reviews", { productId: product.id, sort, page: pageParam, limit: 10 }) as Promise<ReviewPage>,
    getNextPageParam: (last) => (last.meta && last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
  const { rating } = product;
  const all = more.data?.pages.flatMap((page) => page.data.map((review) => ({ ...review, userName: review.userName ?? review.user?.name ?? "Shopper" })));
  const shown = expanded && all ? all : product.topReviews;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-36">
      <SectionTitle id="reviews-title">Ratings &amp; reviews</SectionTitle>
      {rating.count === 0 ? (
        <p className="mt-2 text-ink-soft">No reviews yet. Buy it and be the first to review.</p>
      ) : (
        <div className="mt-3 grid gap-6 md:grid-cols-[16rem_1fr]">
          <div>
            <p className="font-display text-4xl font-bold text-ink">{rating.average.toFixed(1)}</p>
            <Stars rating={rating.average} />
            <p className="mt-1 text-sm text-muted">
              {rating.count} {rating.count === 1 ? "rating" : "ratings"}
            </p>
            <dl className="mt-3 space-y-1">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = rating.breakdown[String(star)] ?? 0;
                const share = rating.count ? Math.round((count / rating.count) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-sm">
                    <dt className="flex w-7 shrink-0 items-center gap-0.5">
                      {star}
                      <Image src="/icons/star-icons8.png" alt="" aria-hidden width={12} height={12} className="size-3" />
                      <span className="sr-only"> stars</span>
                    </dt>
                    <dd className="flex flex-1 items-center gap-2">
                      <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-cream">
                        <span className="block h-full rounded-full bg-wood" style={{ width: `${share}%` }} />
                      </span>
                      <span className="w-8 text-right text-muted">{count}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
          <div className="min-w-0">
            {expanded && (
              <label className="mb-2 flex items-center gap-2 text-sm font-semibold">
                Sort reviews
                <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="min-h-11 rounded-xl border border-line bg-surface px-2">
                  {SORTS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <ul aria-busy={more.isFetching}>
              {shown.map((review) => (
                <ReviewRow key={review.id} review={review} />
              ))}
            </ul>
            {(!expanded && rating.count > product.topReviews.length) || (expanded && more.hasNextPage) ? (
              <button
                type="button"
                onClick={() => (expanded ? more.fetchNextPage() : setExpanded(true))}
                disabled={more.isFetching}
                className="mt-2 min-h-11 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream disabled:opacity-60"
              >
                {more.isFetching ? "Loading…" : expanded ? "Show more reviews" : `See all ${rating.count} reviews`}
              </button>
            ) : null}
            {more.isError && (
              <p role="alert" className="mt-2 text-danger">
                Couldn&apos;t load reviews. Try again.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

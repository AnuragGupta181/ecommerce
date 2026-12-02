"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, type FormEvent } from "react";
import { addRecentSearch } from "@/lib/client/recent-searches";
import { listingHref } from "@/lib/listing";
import { MAX_QUERY_LENGTH } from "@/lib/voice-query";

/** The store's main call to action: what are you looking for? */
export function SearchBox({ className = "" }: { className?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const id = useId();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    if (!q) return router.push("/search");
    addRecentSearch(q);
    router.push(listingHref({ q }, q));
  };

  return (
    <form role="search" onSubmit={submit} className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        Search the market
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
      <input
        id={id}
        name="q"
        maxLength={MAX_QUERY_LENGTH}
        type="search"
        defaultValue={params.get("q") ?? ""}
        placeholder="Search milk, atta, bread…"
        enterKeyHint="search"
        autoComplete="off"
        className="min-h-12 w-full rounded-2xl border border-line bg-surface pr-3 pl-10 text-ink shadow-crate placeholder:text-muted focus:border-awning-deep lg:rounded-xl lg:border-2 lg:border-wood-dark lg:shadow-none"
      />
    </form>
  );
}

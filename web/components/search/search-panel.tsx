"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Mic, MicOff, Search, TrendingUp, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useViewer } from "@/components/providers";
import { ProductShelf } from "@/components/store/sections";
import { useDebounced } from "@/hooks/use-debounced";
import { useVoiceSearch } from "@/hooks/use-voice-search";
import { api } from "@/lib/client/api";
import { readRecentlyViewed } from "@/lib/client/recently-viewed";
import { addRecentSearch, clearRecentSearches, readRecentSearches, removeRecentSearch } from "@/lib/client/recent-searches";
import { formatINR } from "@/lib/format";
import { listingHref } from "@/lib/listing";
import type { SearchLanding, Suggestions } from "@/lib/types";
import { DEFAULT_VOICE_LOCALE, MAX_QUERY_LENGTH, VOICE_LOCALES, type VoiceLocale } from "@/lib/voice-query";

function Chip({ children, onClick, href }: { children: React.ReactNode; onClick?: () => void; href?: string }) {
  const className = "inline-flex min-h-11 items-center rounded-full border-2 border-line bg-surface px-4 font-semibold hover:border-wood";
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {children}
    </button>
  );
}

/** The app's search screen: typeahead with live prices, and a landing page before anything is typed. */
export function SearchPanel() {
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  // null until read from this device, so the landing call waits for the real list.
  const [viewed, setViewed] = useState<string[] | null>(null);
  const [locale, setLocale] = useState<VoiceLocale>(DEFAULT_VOICE_LOCALE);
  const term = useDebounced(q.trim());
  const viewer = useViewer();
  const typing = q.trim().length >= 2;

  useEffect(() => {
    // Reading device storage after mount keeps the server and first client render identical.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecent(readRecentSearches());
    setViewed(readRecentlyViewed());
  }, []);

  const suggestions = useQuery({
    queryKey: ["suggestions", term],
    enabled: term.length >= 2,
    queryFn: () => api.get<Suggestions>("/products/suggestions", { q: term }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const landing = useQuery({
    // "Buy again" is personal: never serve one shopper's landing to another.
    queryKey: ["search-landing", viewer, viewed],
    enabled: viewed !== null,
    queryFn: () => api.get<SearchLanding>("/search/landing", viewed?.length ? { viewed: viewed.join(",") } : {}),
    staleTime: 2 * 60_000,
  });

  const go = (value: string) => {
    const query = value.trim().slice(0, MAX_QUERY_LENGTH);
    if (!query) return;
    addRecentSearch(query);
    router.push(listingHref({ q: query }, query));
  };
  const voice = useVoiceSearch((query) => {
    setQ(query);
    go(query);
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    go(q);
  };

  const data = typing ? suggestions.data : undefined;
  const count = data ? data.products.length + data.categories.length + data.brands.length : 0;

  return (
    <div className="space-y-6">
      <form role="search" onSubmit={submit} className="space-y-2">
        <label htmlFor={inputId} className="sr-only">
          Search for products, brands and more
        </label>
        <div className="flex items-center gap-2 rounded-2xl border-[0.1875rem] border-wood-dark bg-surface px-3 focus-within:border-awning-deep">
          <Search aria-hidden className="size-5 shrink-0 text-muted" />
          <input
            ref={input}
            id={inputId}
            type="search"
            autoFocus
            value={q}
            maxLength={MAX_QUERY_LENGTH}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search for products, brands and more"
            enterKeyHint="search"
            autoComplete="off"
            aria-describedby={`${inputId}-status`}
            className="min-h-14 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted"
          />
          {q && (
            <button type="button" aria-label="Clear search" onClick={() => (setQ(""), input.current?.focus())} className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-cream">
              <X aria-hidden className="size-5" />
            </button>
          )}
          {voice.supported && (
            <button
              type="button"
              aria-label={voice.state.status === "listening" ? "Stop listening" : "Search by voice"}
              aria-pressed={voice.state.status === "listening"}
              onClick={() => (voice.state.status === "listening" ? voice.stop() : voice.start(locale))}
              className="grid size-11 shrink-0 place-items-center rounded-xl text-awning-deep hover:bg-cream aria-pressed:bg-awning-deep aria-pressed:text-awning-ink"
            >
              {voice.state.status === "listening" ? <MicOff aria-hidden className="size-5" /> : <Mic aria-hidden className="size-5" />}
            </button>
          )}
        </div>
        {voice.supported && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Voice language:</span>
            {VOICE_LOCALES.map((option) => (
              <button
                key={option.code}
                type="button"
                aria-pressed={locale === option.code}
                onClick={() => setLocale(option.code)}
                className="min-h-11 rounded-full border-2 border-line px-3 font-semibold aria-pressed:border-awning-deep aria-pressed:bg-cream"
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
        <p id={`${inputId}-status`} aria-live="polite" className="text-sm text-ink-soft">
          {voice.state.status === "listening" ? (voice.state.transcript ? `Heard: “${voice.state.transcript}”` : "Listening… say what you need") : null}
          {voice.state.status === "error" ? <span className="text-danger">{voice.state.error}</span> : null}
          {typing && data ? `${count} ${count === 1 ? "suggestion" : "suggestions"}` : null}
        </p>
      </form>

      {typing ? (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface" aria-busy={suggestions.isFetching}>
          {data?.products.map((product) => (
            <li key={product.id}>
              <Link href={`/product/${product.slug}`} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-cream">
                <span className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-page">
                  {product.imageUrl && <Image src={product.imageUrl} alt="" fill sizes="44px" className="object-contain" />}
                </span>
                <span className="min-w-0 flex-1 truncate">{product.name}</span>
                <span className={`shrink-0 text-sm font-semibold ${product.inStock ? "text-ink" : "text-muted"}`}>{product.inStock ? formatINR(product.price) : "Out of stock"}</span>
              </Link>
            </li>
          ))}
          {data?.categories.map((category) => (
            <li key={category.id}>
              <Link href={listingHref({ category: category.slug }, category.name)} className="flex min-h-12 items-center gap-3 px-3 hover:bg-cream">
                <Search aria-hidden className="size-4 text-muted" />
                <span>
                  {category.name} <span className="text-sm text-muted">in categories</span>
                </span>
              </Link>
            </li>
          ))}
          {data?.brands.map((brand) => (
            <li key={brand.id}>
              <Link href={listingHref({ brand: brand.slug }, brand.name)} className="flex min-h-12 items-center gap-3 px-3 hover:bg-cream">
                <Search aria-hidden className="size-4 text-muted" />
                <span>
                  {brand.name} <span className="text-sm text-muted">brand</span>
                </span>
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => go(q)} className="flex min-h-12 w-full items-center gap-3 px-3 text-left font-semibold hover:bg-cream">
              <Search aria-hidden className="size-4" /> See all results for “{q.trim()}”
            </button>
          </li>
        </ul>
      ) : (
        <div className="space-y-8">
          {recent.length > 0 && (
            <section aria-labelledby="recent-title">
              <div className="mb-2 flex items-center justify-between">
                <h2 id="recent-title" className="font-display text-xl font-bold">
                  Recent searches
                </h2>
                <button type="button" onClick={() => (clearRecentSearches(), setRecent([]))} className="min-h-11 rounded-lg px-2 font-semibold text-awning-deep hover:underline">
                  Clear all
                </button>
              </div>
              <ul className="flex flex-wrap gap-2">
                {recent.map((term) => (
                  <li key={term} className="flex items-center rounded-full border-2 border-line bg-surface">
                    <button type="button" onClick={() => go(term)} className="min-h-11 max-w-[14rem] truncate rounded-l-full pr-1 pl-4 font-semibold">
                      {term}
                    </button>
                    <button type="button" aria-label={`Remove ${term}`} onClick={() => (removeRecentSearch(term), setRecent(readRecentSearches()))} className="grid size-11 place-items-center rounded-r-full hover:bg-cream">
                      <X aria-hidden className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {landing.data && (
            <>
              {landing.data.trending.length > 0 && (
                <section aria-labelledby="trending-title">
                  <h2 id="trending-title" className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
                    <TrendingUp aria-hidden className="size-5 text-muted" /> Trending
                  </h2>
                  <ul className="flex flex-wrap gap-2">
                    {landing.data.trending.map((term) => (
                      <li key={term}>
                        <Chip onClick={() => go(term)}>{term}</Chip>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {landing.data.popularCategories.length > 0 && (
                <section aria-labelledby="popular-title">
                  <h2 id="popular-title" className="mb-2 font-display text-xl font-bold">
                    Popular categories
                  </h2>
                  <ul className="flex flex-wrap gap-2">
                    {landing.data.popularCategories.map((category) => (
                      <li key={category.id}>
                        <Chip href={listingHref({ category: category.slug }, category.name)}>{category.name}</Chip>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <ProductShelf title="Recently viewed" items={landing.data.recentlyViewed} />
              <ProductShelf title="Buy again" items={landing.data.buyAgain} />
              <ProductShelf title="New arrivals" items={landing.data.newArrivals} href={listingHref({ sort: "newest" }, "New arrivals")} />
            </>
          )}
          {landing.isPending && viewed !== null && <div aria-busy="true" aria-label="Loading ideas" className="h-64 animate-pulse rounded-2xl bg-cream" />}
        </div>
      )}
    </div>
  );
}

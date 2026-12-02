"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { bannerHref } from "@/lib/listing";
import type { Banner } from "@/lib/types";

/**
 * Chalkboard offers, scrolled by hand or with the arrows. No autoplay: moving content the
 * shopper didn't ask for is hard to read and fails WCAG 2.2.2.
 */
export function BannerBoard({ banners }: { banners: Banner[] }) {
  const track = useRef<HTMLUListElement>(null);
  if (banners.length === 0) return null;

  const scroll = (direction: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: "smooth" });
  };

  return (
    <section aria-label="Today's offers" className="relative">
      <ul ref={track} className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none]">
        {banners.map((banner, index) => {
          const link = bannerHref(banner);
          const body = (
            <div className="relative h-28 overflow-hidden rounded-xl bg-chalk sm:h-36">
              <Image src={banner.imageUrl} alt="" fill loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} sizes="(min-width: 1024px) 50vw, 90vw" className="object-cover opacity-55" />
              <div className="relative flex h-full flex-col justify-end p-3 text-on-chalk sm:p-4">
                <p className="line-clamp-2 font-display text-lg leading-tight font-bold sm:text-xl">{banner.title}</p>
                {banner.subtitle && <p className="mt-0.5 line-clamp-1 max-w-md text-xs sm:text-sm">{banner.subtitle}</p>}
              </div>
            </div>
          );
          return (
            <li key={banner.id} className="w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.25rem)] lg:w-[calc((100%-1rem)/3)]">
              {link ? (
                link.external ? (
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className="block rounded-xl">
                    {body}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <Link href={link.href} className="block rounded-xl">
                    {body}
                  </Link>
                )
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
      {banners.length > 1 && (
        <div className="pointer-events-none absolute inset-y-0 -inset-x-3 hidden items-center justify-between sm:flex">
          <button type="button" onClick={() => scroll(-1)} aria-label="Previous offers" className="pointer-events-auto grid size-9 place-items-center rounded-full border border-line bg-surface text-ink shadow-crate hover:bg-cream">
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label="Next offers" className="pointer-events-auto grid size-9 place-items-center rounded-full border border-line bg-surface text-ink shadow-crate hover:bg-cream">
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
      )}
    </section>
  );
}

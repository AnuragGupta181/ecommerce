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
      <ul ref={track} className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:thin]">
        {banners.map((banner, index) => {
          const link = bannerHref(banner);
          const body = (
            <div className="relative h-44 overflow-hidden rounded-2xl border-[0.1875rem] border-wood-dark bg-chalk sm:h-56">
              <Image src={banner.imageUrl} alt="" fill priority={index === 0} sizes="(min-width: 1024px) 50vw, 90vw" className="object-cover opacity-45" />
              <div className="relative flex h-full flex-col justify-end p-4 text-on-chalk sm:p-6">
                <p className="font-display text-2xl leading-tight font-bold sm:text-3xl">{banner.title}</p>
                {banner.subtitle && <p className="mt-1 max-w-md text-sm sm:text-base">{banner.subtitle}</p>}
              </div>
            </div>
          );
          return (
            <li key={banner.id} className="w-[88%] shrink-0 snap-start sm:w-[70%] lg:w-[calc(50%-0.375rem)]">
              {link ? (
                link.external ? (
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className="block rounded-2xl">
                    {body}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <Link href={link.href} className="block rounded-2xl">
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
        <div className="mt-1 flex justify-end gap-2">
          <button type="button" onClick={() => scroll(-1)} aria-label="Previous offers" className="grid size-11 place-items-center rounded-full border-2 border-wood-dark bg-surface text-wood-dark hover:bg-cream">
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label="Next offers" className="grid size-11 place-items-center rounded-full border-2 border-wood-dark bg-surface text-wood-dark hover:bg-cream">
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
      )}
    </section>
  );
}

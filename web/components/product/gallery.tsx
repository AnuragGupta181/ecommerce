"use client";

import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type PointerEvent, type TouchEvent } from "react";
import type { ProductDetail } from "@/lib/types";
import { Lightbox } from "./lightbox";

const ZOOM = 2.2;
// A sideways swipe shorter than this is a tap or a scroll, not a photo change.
const SWIPE_PX = 40;

/**
 * Big photo on a white card with thumbnails. With a mouse, hovering zooms where the cursor is;
 * on touch, swipe changes the photo. A click or tap opens the full-screen viewer.
 */
export function Gallery({ images, name }: { images: ProductDetail["images"]; name: string }) {
  const [active, setActive] = useState(0);
  const [zoomAt, setZoomAt] = useState<{ x: number; y: number } | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const touchStart = useRef<number | null>(null);
  const current = images[active] ?? images[0];
  const many = images.length > 1;

  const go = (step: number) => setActive((index) => (index + step + images.length) % images.length);

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    setZoomAt({ x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 });
  }

  function onTouchEnd(event: TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined || !many) return;
    if (Math.abs(end - start) > SWIPE_PX) go(end < start ? 1 : -1);
  }

  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-xl border border-line bg-surface">
        {current ? (
          <button
            type="button"
            onClick={() => setViewerOpen(true)}
            onPointerMove={onPointerMove}
            onPointerLeave={() => setZoomAt(null)}
            onTouchStart={(event) => (touchStart.current = event.touches[0]?.clientX ?? null)}
            onTouchEnd={onTouchEnd}
            aria-label={`Open photo ${active + 1} of ${images.length} full screen`}
            className="relative block size-full cursor-zoom-in"
          >
            <Image
              src={current.url}
              alt={current.alt ?? name}
              fill
              loading="eager"
              fetchPriority="high"
              // Large enough that the hover zoom stays sharp.
              sizes="(min-width: 1024px) 1024px, 100vw"
              className="object-contain p-4 transition-transform duration-150 ease-out motion-reduce:transition-none"
              style={zoomAt ? { transform: `scale(${ZOOM})`, transformOrigin: `${zoomAt.x}% ${zoomAt.y}%` } : undefined}
            />
          </button>
        ) : (
          <div aria-hidden className="grid h-full place-items-center font-display text-6xl text-wood-light">
            {name.slice(0, 1)}
          </div>
        )}
        {current && !zoomAt && (
          <span aria-hidden className="pointer-events-none absolute bottom-3 right-3 grid size-9 place-items-center rounded-full border border-line bg-surface text-ink-soft">
            <Expand className="size-4" />
          </span>
        )}
        {many && !zoomAt && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink hover:bg-page">
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink hover:bg-page">
              <ChevronRight aria-hidden className="size-5" />
            </button>
            <span className="absolute bottom-3 left-3 rounded-full bg-awning px-2.5 py-1 text-xs font-semibold text-awning-ink">
              {active + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {many && (
        <ul aria-label="More photos" className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(index)}
                onMouseEnter={() => setActive(index)}
                aria-label={`Photo ${index + 1} of ${images.length}`}
                aria-pressed={index === active}
                className="relative block size-16 overflow-hidden rounded-lg border border-line bg-surface aria-pressed:border-2 aria-pressed:border-awning sm:size-20"
              >
                <Image src={image.url} alt="" fill sizes="80px" className="object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {current && <Lightbox open={viewerOpen} onClose={() => setViewerOpen(false)} images={images} name={name} index={active} onIndex={setActive} />}
    </div>
  );
}

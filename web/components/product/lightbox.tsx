"use client";

import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { ProductDetail } from "@/lib/types";

const ZOOM = 2.5;

/**
 * Full-screen photo viewer on the native <dialog> (focus trap and Escape come with it). Arrow keys
 * or buttons change the photo; clicking the photo zooms in, and the zoomed photo follows the pointer.
 */
export function Lightbox({ open, onClose, images, name, index, onIndex }: { open: boolean; onClose: () => void; images: ProductDetail["images"]; name: string; index: number; onIndex: (index: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [zoomAt, setZoomAt] = useState<{ x: number; y: number } | null>(null);
  const current = images[index] ?? images[0];
  const many = images.length > 1;

  const close = () => {
    setZoomAt(null);
    onClose();
  };

  const go = (step: number) => {
    setZoomAt(null);
    onIndex((index + step + images.length) % images.length);
  };

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function point(event: MouseEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 };
  }

  return (
    <dialog
      ref={ref}
      aria-label={`${name} photos`}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (!many) return;
        if (event.key === "ArrowRight") go(1);
        if (event.key === "ArrowLeft") go(-1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-surface p-0 text-ink backdrop:bg-ink/60"
    >
      {open && current && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 sm:px-5">
            <p className="min-w-0 truncate text-sm font-semibold">
              {name}
              {many && <span className="ml-2 font-normal text-ink-soft">{index + 1} / {images.length}</span>}
            </p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setZoomAt(zoomAt ? null : { x: 50, y: 50 })} aria-label={zoomAt ? "Zoom out" : "Zoom in"} className="grid size-11 place-items-center rounded-xl hover:bg-page">
                {zoomAt ? <ZoomOut aria-hidden className="size-5" /> : <ZoomIn aria-hidden className="size-5" />}
              </button>
              <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-xl hover:bg-page">
                <X aria-hidden className="size-5" />
              </button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={(event) => setZoomAt(zoomAt ? null : point(event))}
              onMouseMove={(event) => zoomAt && setZoomAt(point(event))}
              aria-label={zoomAt ? "Zoom out" : "Zoom in"}
              className={`relative block size-full ${zoomAt ? "cursor-zoom-out" : "cursor-zoom-in"}`}
            >
              <Image
                src={current.url}
                alt={current.alt ?? name}
                fill
                // Rendered only while the viewer is open, so there is nothing to defer.
                loading="eager"
                sizes="100vw"
                className="object-contain p-4 transition-transform duration-150 ease-out motion-reduce:transition-none sm:p-8"
                style={zoomAt ? { transform: `scale(${ZOOM})`, transformOrigin: `${zoomAt.x}% ${zoomAt.y}%` } : undefined}
              />
            </button>
            {many && (
              <>
                <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface hover:bg-page sm:left-5">
                  <ChevronLeft aria-hidden className="size-6" />
                </button>
                <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface hover:bg-page sm:right-5">
                  <ChevronRight aria-hidden className="size-6" />
                </button>
              </>
            )}
          </div>

          {many && (
            <ul aria-label="All photos" className="flex justify-center gap-2 overflow-x-auto border-t border-line px-3 py-2">
              {images.map((image, i) => (
                <li key={image.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setZoomAt(null);
                      onIndex(i);
                    }}
                    aria-label={`Photo ${i + 1} of ${images.length}`}
                    aria-pressed={i === index}
                    className="relative block size-14 overflow-hidden rounded-lg border border-line bg-surface aria-pressed:border-2 aria-pressed:border-awning"
                  >
                    <Image src={image.url} alt="" fill loading="eager" sizes="56px" className="object-contain p-1" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </dialog>
  );
}

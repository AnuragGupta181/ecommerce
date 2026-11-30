"use client";

import Image from "next/image";
import { useState } from "react";
import type { ProductDetail } from "@/lib/types";

/** Big photo on a cream board, thumbnails to switch. */
export function Gallery({ images, name }: { images: ProductDetail["images"]; name: string }) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0];

  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-2xl border-[0.1875rem] border-wood-dark bg-surface">
        {current ? (
          <Image src={current.url} alt={current.alt ?? name} fill priority sizes="(min-width: 1024px) 40vw, 92vw" className="object-contain p-4" />
        ) : (
          <div aria-hidden className="grid h-full place-items-center font-display text-6xl text-wood-light">
            {name.slice(0, 1)}
          </div>
        )}
      </div>
      {images.length > 1 && (
        <ul aria-label="More photos" className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Photo ${index + 1} of ${images.length}`}
                aria-pressed={index === active}
                className="relative block size-16 overflow-hidden rounded-xl border-2 border-line bg-surface aria-pressed:border-awning-deep sm:size-20"
              >
                <Image src={image.url} alt="" fill sizes="80px" className="object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

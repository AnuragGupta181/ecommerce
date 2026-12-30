"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Link2, RotateCw, Star, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { uploadImage, uploadVendorImage } from "@/lib/server/upload-action";

export const MAX_PRODUCT_PHOTOS = 10;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
// Server Action bodies are capped at 6 MB (next.config.ts); keep a margin for the form overhead.
const MAX_FILE_BYTES = 5.5 * 1024 * 1024;

type Pending = { key: number; name: string; file: File; status: "uploading" | "failed" };
type Update = (change: (current: string[]) => string[]) => void;

let nextKey = 1;

/**
 * Every photo of a product in one place: pick one or many files (or drop them), reorder by drag or
 * the arrow buttons, choose the cover, or paste a link. The first photo is the cover.
 */
export function PhotoManager({ value, onChange, portal = "admin", max = MAX_PRODUCT_PHOTOS }: { value: string[]; onChange: Update; portal?: "admin" | "vendor"; max?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [link, setLink] = useState("");
  const free = max - value.length - pending.length;

  async function uploadOne(item: Pending) {
    const form = new FormData();
    form.set("file", item.file);
    const result = await (portal === "vendor" ? uploadVendorImage : uploadImage)(form);
    if (result.ok) {
      setPending((rows) => rows.filter((row) => row.key !== item.key));
      onChange((current) => [...current, result.data.url]);
    } else {
      setPending((rows) => rows.map((row) => (row.key === item.key ? { ...row, status: "failed" } : row)));
      toast.error(`${item.name}: ${result.message}`);
    }
  }

  async function addFiles(files: File[]) {
    const valid = files.filter((file) => {
      if (!ACCEPTED.includes(file.type)) {
        toast.error(`${file.name}: only JPEG, PNG, WebP, AVIF or GIF`);
        return false;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`${file.name}: larger than 5 MB`);
        return false;
      }
      return true;
    });
    if (valid.length > free) toast.error(`Up to ${max} photos per product. ${Math.max(free, 0)} more can be added.`);
    const queued = valid.slice(0, Math.max(free, 0)).map((file): Pending => ({ key: nextKey++, name: file.name, file, status: "uploading" }));
    if (!queued.length) return;
    setPending((rows) => [...rows, ...queued]);
    // Server Actions run one at a time anyway; awaiting in order keeps the photos in the picked order.
    for (const item of queued) await uploadOne(item);
  }

  function retry(item: Pending) {
    setPending((rows) => rows.map((row) => (row.key === item.key ? { ...row, status: "uploading" } : row)));
    void uploadOne(item);
  }

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= value.length) return;
    onChange((current) => {
      const next = [...current];
      const [photo] = next.splice(from, 1);
      next.splice(to, 0, photo!);
      return next;
    });
  }

  function addLink() {
    const url = link.trim();
    if (!/^https?:\/\//.test(url)) return toast.error("Paste a link that starts with https://");
    if (free <= 0) return toast.error(`Up to ${max} photos per product.`);
    onChange((current) => (current.includes(url) ? current : [...current, url]));
    setLink("");
  }

  function onDropFiles(event: DragEvent) {
    event.preventDefault();
    setDropActive(false);
    // A tile being reordered is also a drag; only real files from the desktop count here.
    if (dragFrom !== null || !event.dataTransfer.files.length) return;
    void addFiles([...event.dataTransfer.files]);
  }

  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label="Product photos"
        className={`grid grid-cols-2 gap-3 rounded-lg p-1 sm:grid-cols-3 lg:grid-cols-4 ${dropActive ? "outline-2 outline-dashed outline-brand-600" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (dragFrom === null) setDropActive(true);
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={onDropFiles}
      >
        {value.map((url, index) => (
          <li
            key={`${url}-${index}`}
            draggable
            onDragStart={() => setDragFrom(index)}
            onDragEnd={() => setDragFrom(null)}
            onDrop={(event) => {
              if (dragFrom === null) return;
              event.preventDefault();
              event.stopPropagation();
              move(dragFrom, index);
              setDragFrom(null);
            }}
            className={`group relative flex aspect-square cursor-grab flex-col overflow-hidden rounded-lg border bg-canvas active:cursor-grabbing ${index === 0 ? "border-2 border-ink-900" : "border-line"} ${dragFrom === index ? "opacity-40" : ""}`}
          >
            {/* Catalog images come from arbitrary hosts; next/image adds nothing in an editor. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Photo ${index + 1}`} className="size-full object-contain p-2" loading="lazy" draggable={false} />
            {index === 0 ? <span className="absolute left-1.5 top-1.5 rounded bg-ink-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">Cover</span> : null}
            <button
              type="button"
              onClick={() => onChange((current) => current.filter((_, i) => i !== index))}
              aria-label={`Remove photo ${index + 1}`}
              className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full border border-line bg-surface text-ink-700 hover:text-danger"
            >
              <X size={14} />
            </button>
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 border-t border-line bg-surface/95 px-1.5 py-1">
              <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} aria-label={`Move photo ${index + 1} left`} className="grid size-7 place-items-center rounded text-ink-700 hover:bg-brand-50 disabled:opacity-30">
                <ArrowLeft size={14} />
              </button>
              {index === 0 ? (
                <span className="text-[11px] font-semibold text-ink-500">Shown first</span>
              ) : (
                <button type="button" onClick={() => move(index, 0)} className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50">
                  <Star size={12} /> Make cover
                </button>
              )}
              <button type="button" onClick={() => move(index, index + 1)} disabled={index === value.length - 1} aria-label={`Move photo ${index + 1} right`} className="grid size-7 place-items-center rounded text-ink-700 hover:bg-brand-50 disabled:opacity-30">
                <ArrowRight size={14} />
              </button>
            </div>
          </li>
        ))}

        {pending.map((item) => (
          <li key={item.key} className="flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-canvas p-2 text-center">
            {item.status === "uploading" ? (
              <>
                <span className="size-6 animate-spin rounded-full border-2 border-brand-600 border-r-transparent" aria-hidden />
                <span className="line-clamp-2 text-xs text-ink-500">Uploading {item.name}</span>
              </>
            ) : (
              <>
                <span className="line-clamp-2 text-xs font-semibold text-danger">{item.name} did not upload</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => retry(item)} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                    <RotateCw size={12} /> Retry
                  </button>
                  <button type="button" onClick={() => setPending((rows) => rows.filter((row) => row.key !== item.key))} className="text-xs font-semibold text-ink-500 hover:underline">
                    Remove
                  </button>
                </div>
              </>
            )}
          </li>
        ))}

        {free > 0 ? (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-surface p-3 text-center text-ink-700 hover:border-brand-600 hover:bg-brand-50"
            >
              <ImagePlus size={24} />
              <span className="text-sm font-semibold">Add photos</span>
              <span className="text-xs text-ink-500">Pick one or many, or drop them here</span>
            </button>
          </li>
        ) : null}
      </ul>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Link2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addLink();
              }
            }}
            placeholder="Or paste a photo link"
            aria-label="Photo link"
            className="h-9 w-full rounded-control border border-line pl-8 pr-3 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>
        <button type="button" onClick={addLink} disabled={!link.trim() || free <= 0} className="h-9 rounded-control border border-line px-3 text-sm font-semibold text-ink-900 hover:bg-brand-50 disabled:opacity-50">
          Add link
        </button>
      </div>

      <p className="text-xs text-ink-500">
        {value.length} of {max} photos. The cover shows in lists; shoppers see all photos on the product page. Drag a photo or use the arrows to change the order. JPEG, PNG or WebP up to 5 MB, square works best.
      </p>

      <input
        ref={input}
        type="file"
        accept={ACCEPTED.join(",")}
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void addFiles(files);
        }}
      />
    </div>
  );
}

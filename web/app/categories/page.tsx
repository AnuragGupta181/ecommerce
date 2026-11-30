import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { HangingSign } from "@/components/market/decor";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { listingHref } from "@/lib/listing";
import { backend } from "@/lib/server/backend";
import type { CategoryNode } from "@/lib/types";

export const metadata: Metadata = {
  title: "Shop by category",
  description: "Fruit and vegetables, dairy, bakery, staples, snacks and household needs from shops near you on GroLo India.",
  alternates: { canonical: "/categories" },
};

function Bubble({ category, size }: { category: Pick<CategoryNode, "name" | "imageUrl">; size: "lg" | "sm" }) {
  return (
    <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-wood-dark bg-cream ${size === "lg" ? "size-16" : "size-12"}`}>
      {category.imageUrl ? (
        <Image src={category.imageUrl} alt="" fill sizes="64px" className="object-cover" />
      ) : (
        <span aria-hidden className="font-display text-xl font-bold text-wood">
          {category.name.slice(0, 1)}
        </span>
      )}
    </span>
  );
}

async function Aisles() {
  let roots: CategoryNode[];
  try {
    roots = (await backend.get<CategoryNode[]>("/categories")).filter((category) => !category.parentId);
  } catch (error) {
    return <ErrorBoard title="The aisles are being rearranged" message={error instanceof ApiError ? error.message : "We couldn't load categories. Please try again."} />;
  }

  return (
    <div className="space-y-8">
      <nav aria-label="Jump to an aisle">
        <ul className="flex flex-wrap justify-center gap-2">
          {roots.map((root) => (
            <li key={root.id}>
              <a href={`#aisle-${root.slug}`} className="inline-flex min-h-11 items-center rounded-full border-2 border-line bg-surface px-4 font-semibold hover:border-wood">
                {root.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {roots.map((root) => (
        <section key={root.id} id={`aisle-${root.slug}`} aria-labelledby={`aisle-${root.slug}-title`} className="scroll-mt-40 rounded-2xl border-2 border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <Bubble category={root} size="lg" />
            <h2 id={`aisle-${root.slug}-title`} className="flex-1 font-display text-2xl font-bold">
              {root.name}
            </h2>
            <Link
              href={listingHref({ category: root.slug }, root.name)}
              className="inline-flex min-h-11 items-center rounded-xl bg-awning-deep px-4 font-semibold text-awning-ink hover:bg-awning"
            >
              Shop all<span className="sr-only">&nbsp;{root.name}</span>
            </Link>
          </div>
          {(root.children ?? []).length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {(root.children ?? []).map((child) => (
                <li key={child.id}>
                  <Link href={listingHref({ category: child.slug }, child.name)} className="flex min-h-14 items-center gap-2 rounded-xl border-2 border-line px-2 py-1.5 hover:border-wood">
                    <Bubble category={child} size="sm" />
                    <span className="min-w-0 text-sm leading-tight font-semibold">{child.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <div className="space-y-6">
      <HangingSign as="h1" swing={false}>
        All aisles
      </HangingSign>
      <Suspense fallback={<div aria-busy="true" aria-label="Loading categories" className="h-96 animate-pulse rounded-2xl bg-cream" />}>
        <Aisles />
      </Suspense>
    </div>
  );
}

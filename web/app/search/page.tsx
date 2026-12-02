import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLineArt } from "@/components/decor/line-art";
import { SearchPanel } from "@/components/search/search-panel";
import { listingHref } from "@/lib/listing";

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

/** `/search?q=…` (from the header, bookmarks or other sites) lands on the results listing. */
async function SearchBody({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const { q } = await searchParams;
  const term = (Array.isArray(q) ? q[0] : q)?.trim();
  if (term) redirect(listingHref({ q: term }, term));
  return <SearchPanel />;
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="relative isolate">
      <PageLineArt />
      <div className="mx-auto max-w-4xl">
        <h1 className="sr-only">Search the market</h1>
        <Suspense>
          <SearchBody searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

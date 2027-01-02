import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReturnView } from "@/components/returns/return-view";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { ReturnDetail } from "@/lib/returns";
import { ApiError, api } from "@/lib/server/api";
import { acceptReturn, quoteReturn, rejectReturn } from "../actions";

export const metadata: Metadata = { title: "Return" };

export default function ReturnPage({ params }: PageProps<"/vendor/returns/[id]">) {
  return (
    <>
      <Link href="/vendor/returns" className="mb-4 inline-flex items-center gap-1.5 font-semibold text-ink-500 hover:text-ink-900">
        <ArrowLeft size={16} /> Returns
      </Link>
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <ReturnContent params={params} />
      </Suspense>
    </>
  );
}

async function ReturnContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await api.get<ReturnDetail>(`/vendor/returns/${id}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return <ReturnView row={row} portal="vendor" actions={{ quote: quoteReturn, accept: acceptReturn, reject: rejectReturn }} />;
}

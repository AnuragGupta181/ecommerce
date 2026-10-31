import type { Metadata } from "next";
import { Suspense } from "react";
import { CreditNoteView } from "@/components/vendor/pos/credit-note-view";
import type { CreditNote } from "@/lib/marketplace-types";
import { api } from "@/lib/server/api";
import { requireVendor } from "@/lib/server/session";
import { PrintOnLoad } from "../../[id]/print-on-load";

export const metadata: Metadata = { title: "Credit note" };

export default function CreditNotePage({ params, searchParams }: PageProps<"/vendor/receipt/credit/[id]">) {
  return (
    <Suspense fallback={<p className="p-4 text-center">Loading…</p>}>
      <Credit params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Credit({ params, searchParams }: Pick<PageProps<"/vendor/receipt/credit/[id]">, "params" | "searchParams">) {
  await requireVendor();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const credit = await api.get<CreditNote>(`/vendor/counter-sales/returns/${id}`);
  return (
    <main className="min-h-screen bg-surface py-4 text-ink-900">
      <CreditNoteView credit={credit} />
      <PrintOnLoad enabled={query.print === "1"} />
    </main>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ShelfLabels } from "@/components/vendor/shelf-labels";
import type { Branch } from "@/lib/marketplace-types";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Shelf labels" };

export default function LabelsPage() {
  return (
    <>
      <PageHeader title="Shelf labels" description="Price and barcode stickers for the shelf, loose goods and your own packs." />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <LabelsLoader />
      </Suspense>
    </>
  );
}

async function LabelsLoader() {
  const branches = await api.get<Branch[]>("/vendor/branches");
  return <ShelfLabels branches={branches.map((branch) => ({ id: branch.id, name: branch.name }))} />;
}

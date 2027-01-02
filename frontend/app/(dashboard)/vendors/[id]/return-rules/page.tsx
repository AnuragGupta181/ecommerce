import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { removeShopReturnRule, saveShopReturnRule } from "@/app/(dashboard)/returns/actions";
import { ReturnRules } from "@/components/returns/return-rules";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { ShopReturnRule } from "@/lib/returns";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Shop's return rules" };

export default function ShopReturnRulesPage({ params }: PageProps<"/vendors/[id]/return-rules">) {
  return (
    <Suspense fallback={<TableSkeleton rows={10} />}>
      <RulesContent params={params} />
    </Suspense>
  );
}

async function RulesContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rules = await api.get<ShopReturnRule[]>(`/admin/return-policies/${id}`);
  return (
    <>
      <Link href={`/vendors/${id}`} className="mb-4 inline-flex items-center gap-1.5 font-semibold text-ink-500 hover:text-ink-900">
        <ArrowLeft size={16} /> Vendor
      </Link>
      <PageHeader title="Shop's return rules" description="The shop's own rule for a category wins over yours. You can change it or take it away here." />
      <ReturnRules rules={rules} canEdit save={saveShopReturnRule.bind(null, id)} remove={removeShopReturnRule.bind(null, id)} />
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { ReturnRules } from "@/components/returns/return-rules";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { ShopReturnRule } from "@/lib/returns";
import { api } from "@/lib/server/api";
import { getPortalProfile } from "@/lib/server/session";
import { removeReturnRule, saveReturnRule } from "../returns/actions";

export const metadata: Metadata = { title: "Return rules" };

export default function ReturnRulesPage() {
  return (
    <>
      <PageHeader title="Return rules" description="Your rule for a category wins over GroLo's. Customers see it before they buy. Damaged, expired or wrong items can always be returned." />
      <Suspense fallback={<TableSkeleton rows={10} />}>
        <RulesContent />
      </Suspense>
    </>
  );
}

async function RulesContent() {
  const [profile, rules] = await Promise.all([getPortalProfile(), api.get<ShopReturnRule[]>("/vendor/return-policies")]);
  return <ReturnRules rules={rules} canEdit={profile.vendorRole === "OWNER"} save={saveReturnRule} remove={removeReturnRule} />;
}

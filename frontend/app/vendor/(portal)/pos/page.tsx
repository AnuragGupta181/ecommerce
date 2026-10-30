import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { PosClient } from "@/components/vendor/pos/pos-client";
import type { Branch, Vendor, VendorExtra } from "@/lib/marketplace-types";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Counter (POS)" };

export default function PosPage() {
  return (
    <>
      <PageHeader title="Counter (POS)" description="Scan, weigh, take cash or UPI, print the bill. Stock leaves at once, first expiry first." />
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <PosLoader />
      </Suspense>
    </>
  );
}

async function PosLoader() {
  const [branches, vendor, extras] = await Promise.all([api.get<Branch[]>("/vendor/branches"), api.get<Vendor>("/vendor/profile"), api.get<VendorExtra[]>("/vendor/extras")]);
  return (
    <PosClient
      branches={branches.map((branch) => ({ id: branch.id, name: branch.name }))}
      extras={extras}
      upiId={vendor.counterUpi ?? vendor.payoutUpi}
      shop={{ shopName: vendor.shopName, address: vendor.address, phone: vendor.phone, gstin: vendor.gstin, gstScheme: vendor.gstScheme }}
    />
  );
}

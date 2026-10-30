import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/server/api";
import type { Brand, Category, Settings } from "@/lib/types";

export const metadata: Metadata = { title: "Add product" };

export default function NewProductPage() {
  return (
    <>
      <PageHeader title="Add product" description="Create a catalog item with its variants and images" />
      <Suspense fallback={<TableSkeleton />}>
        <NewProductForm />
      </Suspense>
    </>
  );
}

async function NewProductForm() {
  const [categories, brands, settings] = await Promise.all([api.get<Category[]>("/admin/categories"), api.get<Brand[]>("/admin/brands"), api.get<Settings>("/admin/settings")]);
  return <ProductForm categories={categories} brands={brands} product={null} gstRates={settings.gstRatesBps} />;
}

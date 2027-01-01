"use client";

import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { createVendorProduct, suggestVendorProduct, type ProductSuggestion } from "@/app/vendor/(portal)/stock/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PhotoManager } from "@/components/products/photo-manager";
import { Switch } from "@/components/ui/switch";
import { GstFields } from "@/components/products/gst-fields";
import type { SellUnit } from "@/lib/types";
import { rupeesToPaise } from "@/lib/format";
import type { GstDefault } from "@/lib/category-gst";
import { useAction } from "@/lib/use-action";

type Option = { id: string; name: string };
type CategoryOption = Option & GstDefault;
type VariantDraft = { key: number; label: string; sku: string; barcode: string; unit: SellUnit; mrp: string; price: string; costPrice: string; stock: string };

let nextKey = 1;
const blankVariant = (): VariantDraft => ({ key: nextKey++, label: "", sku: "", barcode: "", unit: "PIECE", mrp: "", price: "", costPrice: "", stock: "0" });

/** A product that is not in the GroLo catalog yet, listed at one of the shop's branches in the same step. */
export function VendorProductForm({ branches, categories, brands, gstRates }: { branches: Option[]; categories: CategoryOption[]; brands: Option[]; gstRates: number[] }) {
  const router = useRouter();
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [highlights, setHighlights] = useState("");
  const [tags, setTags] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [tracksExpiry, setTracksExpiry] = useState(false);
  const [gstRateBps, setGstRateBps] = useState<number | null>(null);
  const [hsnCode, setHsnCode] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([blankVariant()]);
  const { pending, fieldErrors, run } = useAction();
  const [drafting, setDrafting] = useState(false);
  const [drafted, setDrafted] = useState(false);
  // Fields the owner typed or changed themselves; a later draft never overwrites those.
  const touched = useRef(new Set<string>());
  const lastDrafted = useRef("");

  const edited = (field: string) => touched.current.add(field);

  /** The category fills GST in until the owner types their own. */
  function chooseCategory(id: string) {
    setCategoryId(id);
    const gst = categories.find((category) => category.id === id);
    if (touched.current.has("gst") || !gst) return;
    setGstRateBps(gst.gstRateBps);
    setHsnCode(gst.hsnCode ?? "");
  }

  function applyDraft(draft: ProductSuggestion, force: boolean) {
    const free = (field: string) => force || !touched.current.has(field);
    if (draft.description && free("description")) setDescription(draft.description);
    if (draft.highlights.length && free("highlights")) setHighlights(draft.highlights.join("\n"));
    if (draft.tags.length && free("tags")) setTags(draft.tags.join(", "));
    // A category the owner already picked is never replaced, even on a manual redraft.
    if (draft.categoryId && !touched.current.has("category") && categories.some((category) => category.id === draft.categoryId)) chooseCategory(draft.categoryId);
    if (!touched.current.has("perishable")) setTracksExpiry(draft.perishable);
    setDrafted(true);
  }

  /** `quiet` is the automatic run when the name field is left: a failure there should not interrupt typing. */
  async function draftFromName(quiet: boolean) {
    const trimmed = name.trim();
    if (trimmed.length < 3 || drafting || (quiet && trimmed === lastDrafted.current)) return;
    setDrafting(true);
    lastDrafted.current = trimmed;
    try {
      const result = await suggestVendorProduct(trimmed);
      if (result.ok) applyDraft(result.data, !quiet);
      else if (!quiet) toast.error(result.message);
    } finally {
      setDrafting(false);
    }
  }

  const patchVariant = (key: number, change: Partial<VariantDraft>) => setVariants((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));

  function submit() {
    if (gstRateBps === null) {
      toast.error("Choose a GST rate. Pick 0% only if the item has no GST.");
      return;
    }
    run(
      () =>
        createVendorProduct({
          branchId,
          name,
          description,
          highlights: highlights.split("\n").map((line) => line.trim()).filter(Boolean),
          tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
          categoryId,
          brandId: brandId || null,
          tracksExpiry,
          gstRateBps,
          hsnCode: hsnCode || null,
          images: images.map((url) => ({ url })),
          variants: variants.map((row) => ({
            label: row.label.trim() || "Default",
            sku: row.sku.trim(),
            barcode: row.barcode.trim() || null,
            unit: row.unit,
            mrp: rupeesToPaise(row.mrp || "0"),
            price: rupeesToPaise(row.price || "0"),
            costPrice: row.costPrice.trim() ? rupeesToPaise(row.costPrice) : null,
            // Perishable stock needs an expiry, so it comes in later as batches.
            stock: tracksExpiry ? 0 : Number(row.stock) || 0,
            lowStockThreshold: 5,
          })),
        }),
      { success: "Product created and listed", onSuccess: () => router.push("/vendor/stock") },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card title="Product">
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Name" htmlFor="product-name" error={fieldErrors.name}>
            <Input id="product-name" value={name} onChange={(event) => setName(event.target.value)} onBlur={() => void draftFromName(true)} />
          </Field>
          {branches.length > 1 ? (
            <Field label="Sell at" htmlFor="product-branch">
              <Select id="product-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <div />
          )}
          <Field label="Category" htmlFor="product-category" error={fieldErrors.categoryId}>
            <Select
              id="product-category"
              value={categoryId}
              onChange={(event) => {
                edited("category");
                chooseCategory(event.target.value);
              }}
            >
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Brand (optional)" htmlFor="product-brand">
            <Select id="product-brand" value={brandId} onChange={(event) => setBrandId(event.target.value)}>
              <option value="">No brand</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button size="sm" variant="outline" pending={drafting} disabled={name.trim().length < 3} onClick={() => void draftFromName(false)}>
              <Sparkles size={14} /> Fill details from the name
            </Button>
            <p className="text-xs text-ink-500">
              {drafted ? "Drafted from the name. Check it and fix anything that is not right before you save." : "Type the name and leave the box: description, tags and category are filled in for you."}
            </p>
          </div>
          <div className="sm:col-span-2">
            <Field label="Description" htmlFor="product-description" error={fieldErrors.description}>
              <Textarea
                id="product-description"
                rows={3}
                value={description}
                onChange={(event) => {
                  edited("description");
                  setDescription(event.target.value);
                }}
              />
            </Field>
          </div>
          <Field label="Highlights (one per line)" htmlFor="product-highlights" error={fieldErrors.highlights}>
            <Textarea
              id="product-highlights"
              rows={3}
              value={highlights}
              onChange={(event) => {
                edited("highlights");
                setHighlights(event.target.value);
              }}
            />
          </Field>
          <Field label="Tags (comma separated)" htmlFor="product-tags" error={fieldErrors.tags} hint="Words customers may type to find it. Hindi and Hinglish search tags are added automatically after you save.">
            <Textarea
              id="product-tags"
              rows={3}
              value={tags}
              onChange={(event) => {
                edited("tags");
                setTags(event.target.value);
              }}
            />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-semibold text-ink-700">Photos</p>
            <PhotoManager value={images} onChange={setImages} portal="vendor" />
          </div>
          <div className="flex flex-col gap-1 sm:col-span-2">
            <Switch
              checked={tracksExpiry}
              onChange={(value) => {
                edited("perishable");
                setTracksExpiry(value);
              }}
              label="Perishable (milk, curd, bread, medicine)"
            />
          </div>
          <GstFields
            rates={gstRates}
            rateBps={gstRateBps}
            hsnCode={hsnCode}
            errors={fieldErrors}
            rateHint="Prices include GST. We check it if you change the suggested rate"
            onChange={(change) => {
              edited("gst");
              if (change.rateBps !== undefined) setGstRateBps(change.rateBps);
              if (change.hsnCode !== undefined) setHsnCode(change.hsnCode);
            }}
          />
          <div className="sm:col-span-2">
            {tracksExpiry ? <p className="text-xs text-ink-500">Opening stock is skipped. Add stock from Batches → Receive stock with its expiry date.</p> : null}
          </div>
        </div>
      </Card>

      <Card
        title="Sizes and prices"
        actions={
          <Button size="sm" variant="outline" onClick={() => setVariants((rows) => [...rows, blankVariant()])}>
            <Plus size={14} /> Add size
          </Button>
        }
      >
        <div className="flex flex-col gap-4 p-5">
          {fieldErrors.variants ? <p className="text-xs text-danger">{fieldErrors.variants}</p> : null}
          {variants.map((row, index) => (
            <div key={row.key} className="grid items-end gap-3 rounded-control border border-line p-3 sm:grid-cols-9">
              <Field label="Size / pack" htmlFor={`v-${row.key}-label`}>
                <Input id={`v-${row.key}-label`} placeholder="500 ml" value={row.label} onChange={(event) => patchVariant(row.key, { label: event.target.value })} />
              </Field>
              <Field label="SKU" htmlFor={`v-${row.key}-sku`} error={fieldErrors[`variants.${index}.sku`]}>
                <Input id={`v-${row.key}-sku`} value={row.sku} onChange={(event) => patchVariant(row.key, { sku: event.target.value })} />
              </Field>
              <Field label="Sold as" htmlFor={`v-${row.key}-unit`}>
                <Select id={`v-${row.key}-unit`} value={row.unit} onChange={(event) => patchVariant(row.key, { unit: event.target.value as SellUnit })}>
                  <option value="PIECE">Pack</option>
                  <option value="WEIGHT">Loose (kg)</option>
                </Select>
              </Field>
              <Field label="Barcode" htmlFor={`v-${row.key}-barcode`} error={fieldErrors[`variants.${index}.barcode`]}>
                <Input id={`v-${row.key}-barcode`} value={row.barcode} placeholder="Scan" onChange={(event) => patchVariant(row.key, { barcode: event.target.value.trim() })} />
              </Field>
              <Field label={row.unit === "WEIGHT" ? "MRP /kg (₹)" : "MRP (₹)"} htmlFor={`v-${row.key}-mrp`} error={fieldErrors[`variants.${index}.mrp`]}>
                <Input id={`v-${row.key}-mrp`} inputMode="decimal" value={row.mrp} onChange={(event) => patchVariant(row.key, { mrp: event.target.value })} />
              </Field>
              <Field label={row.unit === "WEIGHT" ? "Price /kg (₹)" : "Price (₹)"} htmlFor={`v-${row.key}-price`} error={fieldErrors[`variants.${index}.price`]}>
                <Input id={`v-${row.key}-price`} inputMode="decimal" value={row.price} onChange={(event) => patchVariant(row.key, { price: event.target.value })} />
              </Field>
              <Field label={row.unit === "WEIGHT" ? "Cost /kg (₹)" : "Cost (₹)"} htmlFor={`v-${row.key}-cost`}>
                <Input id={`v-${row.key}-cost`} inputMode="decimal" value={row.costPrice} onChange={(event) => patchVariant(row.key, { costPrice: event.target.value })} />
              </Field>
              <Field label={row.unit === "WEIGHT" ? "Stock (g)" : "Stock"} htmlFor={`v-${row.key}-stock`}>
                <Input id={`v-${row.key}-stock`} inputMode="numeric" value={row.stock} onChange={(event) => patchVariant(row.key, { stock: event.target.value.replace(/\D/g, "") })} />
              </Field>
              <Button variant="ghost" disabled={variants.length === 1} aria-label="Remove size" onClick={() => setVariants((rows) => rows.filter((item) => item.key !== row.key))}>
                <Trash2 size={16} />
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.push("/vendor/stock")}>
          Cancel
        </Button>
        <Button pending={pending} onClick={submit}>
          Create and list
        </Button>
      </div>
    </div>
  );
}

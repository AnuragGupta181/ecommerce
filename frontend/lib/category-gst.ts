export type GstDefault = { gstRateBps: number | null; hsnCode: string | null };

/** A category's own GST default, else its parent's. Mirrors `categoryGst` in the backend. */
export function gstDefaultOf(category: GstDefault | undefined, parent: GstDefault | undefined): GstDefault {
  const source = category?.gstRateBps != null ? category : parent;
  return { gstRateBps: source?.gstRateBps ?? null, hsnCode: source?.hsnCode ?? null };
}

/** Variant label worth showing: single-variant products are labelled "Default", which tells the shopper nothing. */
export function variantLabel(label: string | null | undefined): string | null {
  const value = label?.trim();
  return value && value.toLowerCase() !== "default" ? value : null;
}

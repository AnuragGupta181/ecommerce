/**
 * schema.org structured data for search engines. `<` is escaped so text from the catalog (a
 * product name with "</script>" in it) cannot close the tag early.
 */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

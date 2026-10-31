"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/server/action";
import { api } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/session";

/** Rebuilds the search index into a new collection; search keeps working on the old one meanwhile. */
export async function reindexSearch() {
  await requireAdmin();
  return runAction(async () => {
    const result = await api.post<{ collection: string; count: number; ms: number }>("/admin/search/reindex");
    revalidatePath("/search");
    return result;
  });
}

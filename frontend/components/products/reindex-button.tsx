"use client";

import { RefreshCw } from "lucide-react";
import { reindexSearch } from "@/app/(dashboard)/search/actions";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

export function ReindexButton() {
  const reindex = useAction();
  return (
    <Button pending={reindex.pending} onClick={() => reindex.run(reindexSearch, { success: "Search index rebuilt" })}>
      <RefreshCw size={16} /> Reindex all
    </Button>
  );
}

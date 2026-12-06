"use client";

import { useState } from "react";
import { PhotoManager } from "@/components/products/photo-manager";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ActionResult } from "@/lib/server/action";
import { useAction } from "@/lib/use-action";

type Save = (urls: string[]) => Promise<ActionResult<unknown>>;

/** Photo editor for a product the shop added itself; saves the whole ordered list at once. */
export function VendorProductPhotos({ initial, save }: { initial: string[]; save: Save }) {
  const [photos, setPhotos] = useState(initial);
  const { pending, run } = useAction();
  const changed = photos.join("\n") !== initial.join("\n");

  return (
    <Card
      title="Photos"
      actions={
        <Button size="sm" pending={pending} disabled={!changed} onClick={() => run(() => save(photos), { success: "Photos saved" })}>
          Save photos
        </Button>
      }
    >
      <div className="p-5">
        <PhotoManager value={photos} onChange={setPhotos} portal="vendor" />
      </div>
    </Card>
  );
}

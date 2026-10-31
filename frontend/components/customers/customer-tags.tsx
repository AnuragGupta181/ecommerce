import { Badge } from "@/components/ui/badge";
import { customerActivity } from "@/lib/status-tones";
import type { CustomerTags } from "@/lib/types";

/** Activity tag plus VIP; nothing for someone who never bought (shown as New by the caller if it wants). */
export function TagBadges({ tags, empty = null }: { tags: Pick<CustomerTags, "activity" | "vip"> | null; empty?: React.ReactNode }) {
  if (!tags) return empty;
  const activity = customerActivity[tags.activity];
  return (
    <span className="inline-flex flex-wrap items-center gap-1" title={activity.hint}>
      <Badge tone={activity.tone}>{activity.label}</Badge>
      {tags.vip ? <Badge tone="brand">VIP</Badge> : null}
    </span>
  );
}

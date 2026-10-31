"use client";

import { Lock, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { formatDateTime } from "@/lib/format";
import { searchTagStatus } from "@/lib/status-tones";
import type { SearchTags, TagBucket } from "@/lib/types";
import { useAction } from "@/lib/use-action";

type Result = { ok: true; data: SearchTags } | { ok: false; message: string; fieldErrors?: Record<string, string> };

const GROUPS: { bucket: TagBucket; label: string; hint: string }[] = [
  { bucket: "tagsEn", label: "English", hint: "wheat flour, atta" },
  { bucket: "tagsHi", label: "हिंदी", hint: "आटा, गेहूं का आटा" },
  { bucket: "tagsHinglish", label: "Hinglish", hint: "aata, gehu ka aata" },
  { bucket: "tagsLocal", label: "Bhojpuri / local", hint: "pisan, karua tel" },
  { bucket: "synonyms", label: "Synonyms", hint: "chakki atta" },
  { bucket: "misspellings", label: "Misspellings", hint: "aatta, wheet flour" },
];
const MAX_TAGS = 15;

/**
 * Search tags grouped by language. A group you edit is locked: regenerating keeps it unless you
 * regenerate that group itself. Shared by the admin product page and the vendor portal.
 */
export function SearchTagsPanel({ initial, save, regenerate }: { initial: SearchTags; save: (buckets: Partial<Record<TagBucket, string[]>>) => Promise<Result>; regenerate: (buckets: TagBucket[]) => Promise<Result> }) {
  const [tags, setTags] = useState(initial);
  const [drafts, setDrafts] = useState<Partial<Record<TagBucket, string[]>>>({});
  const saving = useAction();
  const regenerating = useAction();
  const status = searchTagStatus[tags.status];
  const editable = tags.canEdit;

  const apply = (next: SearchTags) => {
    setTags(next);
    setDrafts({});
  };
  const current = (bucket: TagBucket) => drafts[bucket] ?? tags.buckets[bucket];
  const change = (bucket: TagBucket, next: string[]) => setDrafts((all) => ({ ...all, [bucket]: next }));
  const dirty = Object.keys(drafts).length > 0;

  return (
    <Card
      title="Search tags"
      actions={
        editable ? (
          <div className="flex gap-2">
            {dirty ? (
              <Button variant="outline" size="sm" onClick={() => setDrafts({})}>
                Discard
              </Button>
            ) : null}
            <Button size="sm" variant={dirty ? "primary" : "outline"} disabled={!dirty} pending={saving.pending} onClick={() => saving.run(() => save(drafts), { success: "Tags saved", onSuccess: apply })}>
              Save tags
            </Button>
            <Button size="sm" variant="outline" pending={regenerating.pending} onClick={() => regenerating.run(() => regenerate([]), { success: "Tags regenerated", onSuccess: apply })}>
              <RefreshCw size={14} /> Regenerate
            </Button>
          </div>
        ) : null
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-500">
        <Badge tone={status.tone}>{status.label}</Badge>
        {tags.provider ? (
          <span>
            {tags.provider} · {tags.model}
            {tags.generatedAt ? ` · ${formatDateTime(tags.generatedAt)}` : ""}
          </span>
        ) : (
          <span>Not generated yet</span>
        )}
        {tags.status === "FAILED" && tags.lastError ? <span className="text-danger">{tags.lastError}</span> : null}
        {!editable ? <span>Read only: another shop or the platform created this product.</span> : null}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {GROUPS.map((group) => (
          <TagGroup
            key={group.bucket}
            label={group.label}
            hint={group.hint}
            tags={current(group.bucket)}
            locked={tags.lockedBuckets.includes(group.bucket)}
            edited={drafts[group.bucket] !== undefined}
            editable={editable}
            onChange={(next) => change(group.bucket, next)}
            onRegenerate={() => regenerating.run(() => regenerate([group.bucket]), { success: `${group.label} regenerated`, onSuccess: apply })}
            regenerating={regenerating.pending}
          />
        ))}
      </div>
    </Card>
  );
}

function TagGroup(props: { label: string; hint: string; tags: string[]; locked: boolean; edited: boolean; editable: boolean; regenerating: boolean; onChange: (tags: string[]) => void; onRegenerate: () => void }) {
  const { label, hint, tags, locked, edited, editable, regenerating, onChange, onRegenerate } = props;
  const [text, setText] = useState("");
  const add = () => {
    const fresh = text
      .split(",")
      .map((tag) => tag.trim().replace(/\s+/g, " ").toLowerCase())
      .filter((tag) => tag && !tags.includes(tag));
    if (fresh.length) onChange([...tags, ...fresh].slice(0, MAX_TAGS));
    setText("");
  };

  return (
    <section className="rounded-xl border border-line p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          {label}
          {locked ? (
            <span title="Edited by hand: kept when tags are regenerated" className="text-ink-500">
              <Lock size={13} aria-label="Locked" />
            </span>
          ) : null}
          {edited ? <span className="text-xs font-normal text-brand-700">unsaved</span> : null}
        </h3>
        {editable ? (
          <button type="button" disabled={regenerating} onClick={onRegenerate} className="text-xs font-semibold text-brand-700 hover:underline disabled:opacity-50">
            Regenerate
          </button>
        ) : null}
      </div>
      <div className="flex min-h-8 flex-wrap gap-1.5">
        {tags.length === 0 ? <span className="text-xs text-ink-500">No tags</span> : null}
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs">
            {tag}
            {editable ? (
              <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))} className="text-ink-500 hover:text-danger">
                <X size={12} />
              </button>
            ) : null}
          </span>
        ))}
      </div>
      {editable && tags.length < MAX_TAGS ? (
        <Input
          className="mt-2"
          value={text}
          placeholder={`Add, e.g. ${hint}`}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
      ) : null}
    </section>
  );
}

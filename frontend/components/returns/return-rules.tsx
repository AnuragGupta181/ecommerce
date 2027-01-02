"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Table, THead, Td, Th, Tr } from "@/components/ui/table";
import { ruleLabel, type ReturnPolicy, type ShopReturnRule } from "@/lib/returns";
import { useAction } from "@/lib/use-action";
import { ReturnPolicyFields } from "./return-policy-fields";

type Result = { ok: true; data: unknown } | { ok: false; message: string; fieldErrors?: Record<string, string> };
type Editing = { rule: ShopReturnRule; policy: ReturnPolicy | null; hours: number | null };

/** A shop's own return rule per category, changed by its owner or by the admin. */
export function ReturnRules({ rules, canEdit, save, remove }: { rules: ShopReturnRule[]; canEdit: boolean; save: (categoryId: string, input: { policy: ReturnPolicy; hours: number | null }) => Promise<Result>; remove: (categoryId: string) => Promise<Result> }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const { pending, fieldErrors, setFieldErrors, run } = useAction();
  const ordered = rules.filter((rule) => !rule.parentId).flatMap((parent) => [parent, ...rules.filter((rule) => rule.parentId === parent.categoryId)]);

  function open(rule: ShopReturnRule) {
    setFieldErrors({});
    setEditing({ rule, policy: rule.own?.policy ?? null, hours: rule.own?.hours ?? null });
  }

  function submit() {
    if (!editing) return;
    const { rule, policy, hours } = editing;
    run(() => (policy ? save(rule.categoryId, { policy, hours }) : remove(rule.categoryId)), { success: policy ? "Return rule saved" : "Back to GroLo's rule", onSuccess: () => setEditing(null) });
  }

  return (
    <Card>
      <Table minWidth={720}>
        <THead>
          <Th>Category</Th>
          <Th>GroLo&apos;s rule</Th>
          <Th>What customers get at this shop</Th>
          {canEdit ? <Th /> : null}
        </THead>
        <tbody>
          {ordered.map((rule) => (
            <Tr key={rule.categoryId}>
              <Td className={rule.parentId ? "pl-10" : "font-semibold"}>{rule.name}</Td>
              <Td className="text-ink-700">{ruleLabel(rule.admin)}</Td>
              <Td>
                <span className="flex flex-wrap items-center gap-2">
                  {ruleLabel(rule.effective)}
                  {rule.own ? <Badge tone="brand">Shop&apos;s rule</Badge> : null}
                </span>
              </Td>
              {canEdit ? (
                <Td align="right">
                  <Button size="sm" variant="outline" aria-label={`Change the return rule for ${rule.name}`} onClick={() => open(rule)}>
                    <Pencil size={14} /> Change
                  </Button>
                </Td>
              ) : null}
            </Tr>
          ))}
        </tbody>
      </Table>
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `Returns: ${editing.rule.name}` : "Returns"}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button pending={pending} onClick={submit}>
              Save
            </Button>
          </>
        }
      >
        {editing ? (
          <div className="grid gap-4">
            <ReturnPolicyFields
              policy={editing.policy}
              hours={editing.hours}
              errors={fieldErrors}
              emptyLabel="Same as GroLo's rule"
              hoursHint={`At least ${editing.rule.admin.hours} hours. Empty: same as GroLo's rule`}
              onChange={(change) => setEditing({ ...editing, ...(change.returnPolicy !== undefined ? { policy: change.returnPolicy } : {}), ...(change.returnHours !== undefined ? { hours: change.returnHours } : {}) })}
            />
          </div>
        ) : null}
      </Modal>
    </Card>
  );
}

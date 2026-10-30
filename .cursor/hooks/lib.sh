#!/usr/bin/env bash
# Shared helpers for the agent hooks. Sourced, not executed.
#
# Fail closed: unless allow() runs, the EXIT trap prints a deny and exits 2,
# so a crash, a missing binary or bad input can never let an action through.
set -euo pipefail
set -f # no globbing, so untrusted words are never expanded

HOOK_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ROOT=$(cd "$HOOK_DIR/../.." && pwd)
POLICY="$HOOK_DIR/policy.json"
DECIDED=0

json_escape() { printf '%s' "$1" | tr -d '"\\' | tr '\n\r\t' '   '; }

deny() {
  local reason
  reason=$(json_escape "${1:-denied by agent policy}")
  DECIDED=1
  printf '{"permission":"deny","user_message":"Blocked by repo policy: %s","agent_message":"Blocked by repo policy: %s. See docs/PROJECT-CONTEXT.md. Do not retry or work around it; ask the repository owner to update .cursor/hooks/policy.json."}\n' "$reason" "$reason"
  exit 2
}

allow() {
  DECIDED=1
  printf '{"permission":"allow"}\n'
  exit 0
}

on_exit() {
  if [[ $DECIDED -eq 0 ]]; then
    printf '{"permission":"deny","user_message":"Blocked by repo policy: hook failed","agent_message":"Blocked by repo policy: the guard hook failed, so the action is denied (fail closed)."}\n'
    exit 2
  fi
}
trap on_exit EXIT

# Every binary the hooks use must exist, else deny.
for bin in jq grep tr sed realpath dirname cat; do
  command -v "$bin" >/dev/null 2>&1 || deny "required binary missing: $bin"
done

[[ -r $POLICY ]] || deny "policy file missing"
jq -e . "$POLICY" >/dev/null 2>&1 || deny "policy file is not valid JSON"

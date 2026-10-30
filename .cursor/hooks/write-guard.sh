#!/usr/bin/env bash
# preToolUse hook for Write and Delete. Allows writes only to paths in policy.json (write.allow).
# Deletes are denied outright. Paths are resolved (symlinks, "..") before matching.
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

input=$(cat)
tool=$(jq -er '.tool_name | select(type == "string")' <<<"$input") || deny "no tool name in hook input"

mapfile -t deny_tools < <(jq -r '.write.deny_tools[]' "$POLICY")
for t in "${deny_tools[@]}"; do
  [[ $tool == "$t" ]] && deny "$tool operations are not allowed"
done

# The path field name is not documented for every tool, so check the likely ones.
mapfile -t paths < <(jq -r '[.tool_input.file_path, .tool_input.path, .tool_input.target_file, .tool_input.filePath]
  | map(select(type == "string" and length > 0)) | unique[]' <<<"$input")
[[ ${#paths[@]} -gt 0 ]] || deny "no target path found for $tool"

mapfile -t allow_globs < <(jq -r '.write.allow[]' "$POLICY")
mapfile -t deny_globs < <(jq -r '.write.deny[]' "$POLICY")
mapfile -t except_globs < <(jq -r '.write.deny_exceptions[]' "$POLICY")

matches_any() { # $1 = path, rest = globs
  local p=$1 g
  shift
  for g in "$@"; do
    g=${g//\*\*/\*}
    # shellcheck disable=SC2053
    [[ $p == $g ]] && return 0
  done
  return 1
}

for p in "${paths[@]}"; do
  [[ $p == /* ]] || p="$ROOT/$p"
  real=$(realpath -m -- "$p")
  [[ $real == "$ROOT"/* ]] || deny "path is outside the repository: $real"
  rel=${real#"$ROOT"/}

  if matches_any "$rel" "${deny_globs[@]}" && ! matches_any "$rel" "${except_globs[@]}"; then
    deny "writes to $rel are denied"
  fi
  matches_any "$rel" "${allow_globs[@]}" || deny "$rel is not in the write allowlist"
done

allow

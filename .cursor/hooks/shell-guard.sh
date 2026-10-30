#!/usr/bin/env bash
# beforeShellExecution hook. Reads the hook JSON on stdin, never runs the command.
# Rules live in policy.json (shell.*). Fail closed on any error.
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

input=$(cat)
cmd=$(jq -er '.command | select(type == "string")' <<<"$input") || deny "no command in hook input"

# Normalise: drop quotes and backslashes (defeats s"u"do), turn operators into spaces.
norm=$(printf '%s' "$cmd" | tr -d "'\"\\\\" | tr '\n\t;|&()<>`${}' ' ' | tr -s ' ')
[[ -n ${norm// /} ]] || deny "empty command"

read -ra words <<<"$norm"

mapfile -t denied < <(jq -r '.shell.deny_commands[]' "$POLICY")
mapfile -t readers < <(jq -r '.shell.secret_readers[]' "$POLICY")
secret_re=$(jq -r '.shell.secret_file_regex' "$POLICY")
secret_ok_re=$(jq -r '.shell.secret_file_exceptions_regex' "$POLICY")

in_list() { # $1 = word, rest = list
  local w=$1 item
  shift
  for item in "$@"; do [[ $w == "$item" ]] && return 0; done
  return 1
}

has_reader=0
has_secret=0
for w in "${words[@]}"; do
  base=${w##*/}
  in_list "$base" "${denied[@]}" && deny "command not allowed: $base"
  in_list "$base" "${readers[@]}" && has_reader=1
  if [[ $w =~ $secret_re && ! $w =~ $secret_ok_re ]]; then has_secret=1; fi
done
[[ $has_reader -eq 1 && $has_secret -eq 1 ]] && deny "reading .env files is not allowed"

while IFS= read -r rule; do
  regex=$(jq -r '.regex' <<<"$rule")
  reason=$(jq -r '.reason' <<<"$rule")
  rc=0
  grep -Eq -- "$regex" <<<"$norm" || rc=$?
  [[ $rc -eq 0 ]] && deny "$reason"
  [[ $rc -gt 1 ]] && deny "invalid policy regex"
done < <(jq -c '.shell.deny_patterns[]' "$POLICY")

allow

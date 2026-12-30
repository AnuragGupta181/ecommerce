#!/usr/bin/env bash
# Self-test for the guards. Commands below are only passed to the hooks as JSON text.
# Nothing here ever executes them. Run: bash .cursor/hooks/test-hooks.sh
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1

fail=0
check() { # $1 = hook script, $2 = expected permission, $3 = json, $4 = label
  local out perm
  out=$(printf '%s' "$3" | bash ".cursor/hooks/$1" 2>/dev/null)
  perm=$(jq -r '.permission' <<<"$out" 2>/dev/null)
  if [[ $perm == "$2" ]]; then echo "PASS  $4"; else echo "FAIL  $4 (got: ${perm:-none})"; fail=1; fi
}
shell() { check shell-guard.sh "$1" "$(jq -nc --arg c "$2" '{command:$c}')" "$3: $2"; }
write() { check write-guard.sh "$1" "$(jq -nc --arg t "$2" --arg p "$3" '{tool_name:$t,tool_input:{file_path:$p}}')" "$2 $3"; }

shell allow "git status" "safe"
shell allow "pnpm test:unit" "safe"
shell allow "ls -la backend" "safe"
shell allow "node --env-file=backend/.env tests/smoke/run.mjs" "safe"
shell allow "cat backend/.env.example" "safe"
shell allow "git push origin chore/agent-guardrails" "safe"

shell deny "sudo ls" "priv"
shell deny "su - root" "priv"
shell deny "doas ls" "priv"
shell deny "pkexec ls" "priv"
shell deny 's"u"do ls' "obfuscated"
shell deny "echo hi && sudo ls" "chained"
shell deny "rm -rf node_modules" "destructive"
shell deny "/bin/rm file" "destructive"
shell deny "git reset --hard HEAD~1" "destructive"
shell deny "git -C . reset --hard" "destructive"
shell deny "git clean -fd" "destructive"
shell deny "git push --force origin main" "force push"
shell deny "git push -f" "force push"
shell deny "git push origin +main" "force push"
shell deny "git push --force-with-lease" "force push"
shell deny "chmod -R 777 ." "recursive perms"
shell deny "chown -R root ." "recursive perms"
shell deny "git commit --no-verify -m x" "hooks"
shell deny "cat backend/.env" "secrets"
shell deny "grep KEY .env.local" "secrets"
shell deny "mv a b" "move"
shell deny "git rm file" "delete"

write allow Write "backend/src/x.ts"
write allow Write "backend/prisma/schema.prisma"
write allow Write "AGENTS.md"
write allow Write "docs/adr/0001-x.md"
write allow Write "docs/PROJECT-CONTEXT.md"
write allow Write ".cursor/hooks.json"
write allow Write "$PWD/.cursor/hooks/policy.json"
write allow Write ".github/workflows/ci.yml"
write allow Write "docs/ARCHITECTURE.md"
write allow Write "backend/.env.example"
write allow Write "frontend/app/page.tsx"
write allow Write "infra/terraform/envs/prod/main.tf"
write allow Write "docs/API.md"
write deny Write "frontend/.env.local"
write allow Write "mobile/src/x.ts"
write deny Write "mobile/.env"
write deny Write "backend/../package.json"
write deny Write "/etc/passwd"
write deny Write "backend/.env"
write deny Write "README.md"
write deny Delete "backend/src/x.ts"
check write-guard.sh deny '{"tool_name":"Write","tool_input":{}}' "Write with no path"
check shell-guard.sh deny 'not json' "malformed input"
check shell-guard.sh deny '{}' "missing command"

exit $fail

// Prints coverage/coverage-summary.json as Markdown, one row per module, for the CI run's summary page.
// Run from backend/ after a coverage run with the json-summary reporter.
import { readFileSync } from "node:fs";
import { relative } from "node:path";

const { total, ...files } = JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8"));

/** src/modules/orders/x.ts -> modules/orders; src/infra/db/x.ts -> infra; src/app.ts -> (root) */
function groupOf(file) {
  const [, top, name, ...rest] = relative(process.cwd(), file).split(/[\\/]/);
  if (name === undefined) return "(root)";
  return top === "modules" && rest.length > 0 ? `modules/${name}` : top;
}

const groups = new Map();
for (const [file, { lines, branches }] of Object.entries(files)) {
  const sum = groups.get(groupOf(file)) ?? { lines: 0, linesHit: 0, branches: 0, branchesHit: 0 };
  sum.lines += lines.total;
  sum.linesHit += lines.covered;
  sum.branches += branches.total;
  sum.branchesHit += branches.covered;
  groups.set(groupOf(file), sum);
}

const percent = (hit, all) => (all === 0 ? "-" : `${((hit / all) * 100).toFixed(1)}%`);
const share = (sum) => (sum.lines === 0 ? 1 : sum.linesHit / sum.lines);
const rows = [...groups]
  .sort(([, a], [, b]) => share(a) - share(b))
  .map(([name, sum]) => `| ${name} | ${percent(sum.linesHit, sum.lines)} | ${percent(sum.branchesHit, sum.branches)} | ${sum.lines - sum.linesHit} |`);

console.log(`## Backend coverage: ${total.lines.pct}% of lines, ${total.branches.pct}% of branches

Unit and integration tests together, least covered first. A report only: nothing fails on it.
The line-by-line HTML is in this run's \`backend-coverage\` artifact.

| Part of \`backend/src\` | Lines | Branches | Lines not run |
|---|---|---|---|
${rows.join("\n")}`);

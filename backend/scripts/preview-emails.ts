import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderEmail } from "../src/integrations/notify/templates.js";
import { samples } from "./email-samples.js";

/**
 * Writes every email, filled with made-up data, to one HTML page. Sends nothing.
 *
 *   pnpm email:preview            # backend/.preview/emails.html
 *   pnpm email:preview <folder>
 */
const folder = resolve(process.argv[2] ?? ".preview");
const brand = { storeName: "GroLo India", supportEmail: "support@groloindia.com" };
const attribute = (html: string) => html.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

const cards = Object.entries(samples).map(([name, content]) => {
  const { subject, html } = renderEmail(brand, content);
  return `<section><h2>${name}</h2><p>Subject: ${attribute(subject)}</p><iframe title="${name}" srcdoc="${attribute(html)}" onload="this.style.height=this.contentDocument.documentElement.scrollHeight+'px'"></iframe></section>`;
});

mkdirSync(folder, { recursive: true });
const file = resolve(folder, "emails.html");
writeFileSync(
  file,
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Email preview</title><style>body{font-family:Arial,sans-serif;margin:24px;background:#fff;color:#0B1F33}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:28px;align-items:start}h2{font-size:15px;margin:0}p{font-size:13px;color:#4A6380;margin:4px 0 8px}iframe{width:100%;border:0;height:420px}</style></head><body><h1>${cards.length} emails</h1><main>${cards.join("")}</main></body></html>`,
);
process.stdout.write(`${cards.length} emails: ${file}\n`);

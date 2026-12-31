import type { Brand, EmailContent, Rendered } from "./types.js";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const present = (lines: EmailContent["lines"]) => (lines ?? []).filter((line): line is string => Boolean(line));
const presentDetails = (details: EmailContent["details"]) => (details ?? []).filter((row): row is [string, string] => Boolean(row[1]));

const INK = "#0B1F33";
const NAVY = "#0B3D6B";
const MUTED = "#4A6380";
const LINE = "#C8D9EB";
const PAGE = "#F0F6FC";

/** Plain text: the email's text part, and the body of the matching WhatsApp message. */
export function renderText(content: EmailContent): string {
  const details = presentDetails(content.details).map(([label, value]) => (value.includes("\n") ? `${label}:\n${value}` : `${label}: ${value}`));
  return [
    content.heading,
    content.greeting,
    ...present(content.lines),
    content.code,
    details.join("\n"),
    ...present(content.closing),
    content.action && `${content.action.label}: ${content.action.url}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const paragraph = (line: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;white-space:pre-line">${escapeHtml(line)}</p>`;

function detailsTable(details: [string, string][]): string {
  if (details.length === 0) return "";
  const rows = details
    .map(
      ([label, value], index) =>
        `<tr><td style="padding:10px 12px 10px 0;width:34%;font-size:14px;color:${MUTED};vertical-align:top${index ? `;border-top:1px solid ${LINE}` : ""}">${escapeHtml(label)}</td><td style="padding:10px 0;font-size:14px;line-height:1.5;white-space:pre-line;vertical-align:top;word-break:break-word${index ? `;border-top:1px solid ${LINE}` : ""}">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;border-top:1px solid ${LINE};border-bottom:1px solid ${LINE}">${rows}</table>`;
}

/** Selectable as one run of digits, so copying the code never picks up spaces. */
const codeBlock = (code: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px"><tr><td align="center" style="background:${PAGE};border:1px solid ${LINE};border-radius:12px;padding:18px 12px;font-family:Consolas,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${NAVY}">${escapeHtml(code)}</td></tr></table>`;

const button = ({ label, url }: { label: string; url: string }) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 16px"><tr><td style="background:${NAVY};border-radius:10px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a></td></tr></table>`;

function renderHtml(brand: Brand, content: EmailContent): string {
  const store = escapeHtml(brand.storeName);
  const support = escapeHtml(brand.supportEmail);
  const body = [
    content.greeting ? paragraph(content.greeting) : "",
    ...present(content.lines).map(paragraph),
    content.code ? codeBlock(content.code) : "",
    detailsTable(presentDetails(content.details)),
    ...present(content.closing).map(paragraph),
    content.action ? button(content.action) : "",
  ].join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.subject)}</title></head>
<body style="margin:0;background:${PAGE};font-family:Arial,Helvetica,sans-serif;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:14px;overflow:hidden;text-align:left">
<tr><td style="background:${NAVY};color:#ffffff;padding:18px 24px;font-size:20px;font-weight:800">${store}</td></tr>
<tr><td style="padding:26px 24px 12px"><h1 style="font-size:20px;line-height:1.3;margin:0 0 16px">${escapeHtml(content.heading)}</h1>${body}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid ${LINE};font-size:12px;line-height:1.6;color:${MUTED}">This is an automated message from ${store}.${support ? `<br>Need help? Write to <a href="mailto:${support}" style="color:${NAVY}">${support}</a>` : ""}</td></tr>
</table></td></tr></table></body></html>`;
}

export function renderEmail(brand: Brand, content: EmailContent): Rendered {
  const footer = brand.supportEmail ? `Need help? Write to ${brand.supportEmail}` : null;
  return {
    subject: content.subject,
    text: [renderText(content), footer].filter(Boolean).join("\n\n"),
    html: renderHtml(brand, content),
  };
}

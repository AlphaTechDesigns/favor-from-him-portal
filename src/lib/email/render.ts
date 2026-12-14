// Template markup → branded HTML + plain text.
//   blank line          → new paragraph
//   - item              → bullet list
//   **bold**            → bold
//   [text](url)         → link
//   [[button:Label|url]] → pill button
//   {{variable}}        → personalization (HTML-escaped)
import type { Context } from "./variables";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function interpolate(src: string, ctx: Context, escape = true): string {
  return src.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k: string) => {
    const v = ctx[k] ?? "";
    return escape ? esc(v) : v;
  });
}

/** Variables used in a template that aren't known — shown as warnings in the editor. */
export function unknownVariables(src: string, known: string[]): string[] {
  const found = new Set<string>();
  for (const m of src.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) {
    const k = m[1];
    if (!known.includes(k) && !k.startsWith("answers.")) found.add(k);
  }
  return [...found];
}

const NAVY = "#0B1215"; // site --navy
const TEAL_STRONG = "#00788A"; // site --gold-text (links)
const TEAL = "#02A3B8"; // site --gold (accent bar)

function inline(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+|tel:[^)\s]+)\)/g,
      `<a href="$2" style="color:${TEAL_STRONG};text-decoration:underline">$1</a>`);
}

function bodyToHtml(body: string, ctx: Context): string {
  // Escape the template's own text, then interpolate (also escaped): neither the
  // template author nor applicant-supplied values can inject raw HTML. Only the
  // markup below (bold, links, lists, buttons) produces tags.
  const text = interpolate(esc(body), ctx, true);
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks
    .map((b) => {
      const btn = b.match(/^\[\[button:([^|\]]+)\|([^\]]+)\]\]$/);
      if (btn) {
        const href = btn[2].trim().replace(/&amp;/g, "&");
        if (!/^https?:\/\//.test(href)) return "";
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="background:${NAVY};border-radius:999px">
<a href="${esc(href)}" style="display:inline-block;padding:13px 28px;color:#fff;font-family:'Plus Jakarta Sans',Arial,sans-serif;font-size:16px;font-weight:700;text-decoration:none;border-radius:999px">${btn[1].trim()}</a></td></tr></table>`;
      }
      const lines = b.split("\n");
      if (lines.every((l) => /^\s*-\s+/.test(l))) {
        return `<ul style="margin:0 0 16px;padding-left:20px">${lines
          .map((l) => `<li style="margin:0 0 6px">${inline(l.replace(/^\s*-\s+/, ""))}</li>`)
          .join("")}</ul>`;
      }
      return `<p style="margin:0 0 16px">${inline(lines.join("<br>"))}</p>`;
    })
    .join("\n");
}

function bodyToText(body: string, ctx: Context): string {
  return interpolate(body, ctx, false)
    .replace(/\[\[button:([^|\]]+)\|([^\]]+)\]\]/g, "$1: $2")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
}

export function renderEmail(t: { subject: string; body: string }, ctx: Context, opts: { neutral?: boolean; appUrl?: string } = {}) {
  const subject = interpolate(t.subject, ctx, false).replace(/[\r\n]+/g, " ").trim();
  const content = bodyToHtml(t.body, ctx);
  const logo = opts.appUrl ? `${opts.appUrl}/emblem.png` : ""; // PNG: Outlook and Gmail don't show WebP
  // Neutral mode (safety cases): no logo, no organization name in the header.
  const header = opts.neutral
    ? `<td style="padding:22px 32px;background:#F4F4F4;font-family:Arial,sans-serif;font-size:14px;color:#333">Message about your request</td>`
    : `<td style="padding:18px 32px;background:${NAVY}">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          ${logo ? `<td style="padding-right:12px"><img src="${logo}" width="24" height="40" alt="" style="display:block"></td>` : ""}
          <td style="font-family:Cinzel,Georgia,serif;font-weight:700;font-size:21px;letter-spacing:.03em;color:${TEAL}">FAVOR FROM HIM<br><span style="font-family:Georgia,serif;font-style:italic;font-weight:400;font-size:12px;letter-spacing:0;color:#C3C2C2">Grace Through Sacrifice</span></td>
        </tr></table></td>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#F2F6F7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F6F7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #EEE">
<tr>${header}</tr>
<tr><td style="height:4px;background:${opts.neutral ? "#DDD" : TEAL}"></td></tr>
<tr><td style="padding:32px;font-family:'Plus Jakarta Sans',Arial,sans-serif;font-size:16px;line-height:1.6;color:#0B1215">${content}</td></tr>
${opts.neutral ? "" : `<tr><td style="padding:20px 32px;border-top:1px solid #EEE;font-family:'Plus Jakarta Sans',Arial,sans-serif;font-size:13px;line-height:1.5;color:#56676C">
Favor From Him Inc. · 336-355-8169 · <a href="mailto:djparnell@favorfromhim.org" style="color:#56676C">djparnell@favorfromhim.org</a><br>
Mon, Tue, Thu 9 AM–4 PM · Wed & Fri 9 AM–12 PM<br>
We are not an emergency service. In an emergency, call 911. For housing crisis help any time, dial 211.</td></tr>`}
</table></td></tr></table></body></html>`;
  return { subject, html, text: bodyToText(t.body, ctx) };
}

import type { Resume } from './resume.js';
import { coverHTML, type CoverLetter } from './cover.js';
import { resumeHTML } from './render.js';
import { esc } from './text.js';
import { fontFaces } from './fonts.js';

/**
 * Wraps a sheet for printing with no browser header or footer.
 *
 * Browsers print their header (date, title) and footer (URL, page number) inside the
 * @page margin, so the page margin is 0 and the white space is drawn by the document.
 * A table's header and footer rows repeat on every printed page in every major
 * browser, so the empty ones below give each page its top and bottom margin;
 * side padding gives the left and right. The table is presentational only: the
 * resume text sits in a single cell, so its reading order (what ATS see) is unchanged.
 */
function printable(title: string, css: string, origin: string, body: string, my: number, mx: number): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<style>${fontFaces(origin)}\n${css}
@page{size:A4;margin:0}
html,body{margin:0;background:#fff}
.pg{width:100%;border-collapse:collapse;border-spacing:0}
.pg td{padding:0}
.pg .pg-m{height:${my}mm}
.pg .pg-c{padding:0 ${mx}mm}
@media print{.sheet{box-shadow:none;padding:0;width:auto;min-height:0;transform:none}}</style></head>
<body><table class="pg" role="presentation"><thead><tr><td><div class="pg-m"></div></td></tr></thead>
<tfoot><tr><td><div class="pg-m"></div></td></tr></tfoot>
<tbody><tr><td class="pg-c"><div class="sheet">${body}</div></td></tr></tbody></table></body></html>`;
}

/**
 * A complete standalone HTML document for one resume, used for PDF rendering.
 * `origin` is where /fonts is served from (the site origin when rendering on the server).
 */
export function resumeDocument(r: Resume, css: string, origin = ''): string {
  // Margins match the preview (Preview.tsx): top/bottom = margin, sides = margin + 1.
  return printable(r.contact.name || 'Resume', css, origin, resumeHTML(r), r.layout.margin, r.layout.margin + 1);
}

export function coverDocument(c: CoverLetter, css: string, origin = ''): string {
  const title = c.contact.name ? `${c.contact.name} cover letter` : 'Cover letter';
  return printable(title, css, origin, coverHTML(c), c.layout.margin, c.layout.margin + 2);
}

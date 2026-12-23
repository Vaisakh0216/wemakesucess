/**
 * Rich text for resume and cover letter fields.
 *
 * Fields stay plain strings so old data, CV import, AI writing help and ATS checks keep
 * working. Formatting is a small markdown-like markup that the rich editor writes:
 *
 *   **bold**   *italic*   __underline__   [link text](https://…)
 *   "- item" lines make a bulleted list, "1. item" lines a numbered list,
 *   a blank line starts a new paragraph, and \ escapes a literal * _ [ or \.
 *
 * Output is plain semantic HTML (strong, em, u, a, ul, ol, p) that every ATS reads as text.
 */
import { csv, esc } from './text.js';

const PH = 0xe000; // private-use placeholders for escaped characters
const BULLET = /^\s*(?:(?:[-•–]|\*(?=\s))\s*)+/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+/;

/** Links the editor allows: web, mail and phone. Anything else is shown as text. */
export function safeUrl(u: string): string {
  const s = u.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(s)) return `https://${s}`;
  if (/^\S+@\S+\.\S+$/.test(s)) return `mailto:${s}`;
  return '';
}

type Flag = 'b' | 'i' | 'u';
const TAG: Record<Flag, string> = { b: 'strong', i: 'em', u: 'u' };
const ORDER: Flag[] = ['b', 'i', 'u'];

/**
 * Markers are toggles: "*" flips italic, "**" bold, "***" both, "__" underline. A marker
 * only opens before a non-space and only closes after one, and one left open at the end of
 * the line is plain text, so stray asterisks in old text ("5* hotel") stay as typed.
 */
function styled(s: string, html: boolean): string {
  type Tok = { text: string } | { mark: string; flags: Flag[]; open: boolean; close: boolean };
  const toks: Tok[] = [];
  const re = /\*+|__/g;
  let at = 0;
  for (let m; (m = re.exec(s)); ) {
    if (m.index > at) toks.push({ text: s.slice(at, m.index) });
    const mark = m[0];
    const flags: Flag[] = mark === '__' ? ['u'] : mark.length === 1 ? ['i'] : mark.length === 2 ? ['b'] : mark.length === 3 ? ['b', 'i'] : [];
    const prev = s[m.index - 1];
    const next = s[m.index + mark.length];
    toks.push(flags.length ? { mark, flags, open: !!next && /\S/.test(next), close: !!prev && /\S/.test(prev) } : { text: mark });
    at = m.index + mark.length;
  }
  if (at < s.length) toks.push({ text: s.slice(at) });

  // Decide which markers are real, dropping any that would be left open.
  const forced = new Set<number>();
  let literal = new Set<number>();
  for (;;) {
    literal = new Set(forced);
    const open: Partial<Record<Flag, number>> = {};
    let bad = -1;
    toks.forEach((t, k) => {
      if ('text' in t || literal.has(k)) return;
      const ok = t.flags.every((f) => (open[f] !== undefined ? t.close : t.open));
      if (!ok) return void literal.add(k);
      for (const f of t.flags) open[f] = open[f] === undefined ? k : undefined;
    });
    for (const f of ORDER) if (open[f] !== undefined) bad = open[f]!;
    if (bad < 0) break;
    forced.add(bad);
  }

  let out = '';
  const stack: Flag[] = [];
  toks.forEach((t, k) => {
    if ('text' in t || literal.has(k)) {
      const v = 'text' in t ? t.text : t.mark;
      out += html ? esc(v) : v;
      return;
    }
    if (!html) return;
    const closing = t.flags.filter((f) => stack.includes(f));
    const opening = ORDER.filter((f) => t.flags.includes(f) && !stack.includes(f));
    if (closing.length) {
      // Close everything down to the outermost closing tag, then reopen what stays on.
      const above = stack.splice(Math.min(...closing.map((f) => stack.indexOf(f))));
      for (const f of [...above].reverse()) out += `</${TAG[f]}>`;
      for (const f of above) if (!closing.includes(f)) (out += `<${TAG[f]}>`), stack.push(f);
    }
    for (const f of opening) {
      out += `<${TAG[f]}>`;
      stack.push(f);
    }
  });
  return out;
}

function format(src: string, html: boolean): string {
  const kept: string[] = [];
  const s = src.replace(/\\([\\*_[\]().#-])/g, (_, c: string) => String.fromCharCode(PH + kept.push(c) - 1));
  const restore = (v: string, escape: boolean) =>
    v.replace(/[\ue000-\uf8ff]/g, (c) => {
      const x = kept[c.charCodeAt(0) - PH] ?? '';
      return escape ? esc(x) : x;
    });
  let out = '';
  let at = 0;
  for (const m of s.matchAll(/\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
    out += styled(s.slice(at, m.index), html);
    const text = styled(m[1], html);
    const href = html ? safeUrl(restore(m[2], false)) : '';
    out += href ? `<a href="${esc(href)}">${text}</a>` : text;
    at = m.index + m[0].length;
  }
  out += styled(s.slice(at), html);
  return restore(out, html);
}

/** One line of rich text as inline HTML (escaped). */
export const inlineHTML = (s: string): string => format(s, true);
/** One line of rich text with the markup removed, for ATS checks, AI prompts and plain-text export. */
export const plainInline = (s: string): string => format(s, false);

export type Block = { kind: 'p'; lines: string[] } | { kind: 'ul' | 'ol'; items: string[] };

/**
 * Split rich text into blocks. In list mode (achievement and one-per-line fields) every
 * line is a list item and unmarked lines are bullets, as they always were.
 */
export function blocks(src: string | undefined, listMode = false): Block[] {
  const out: Block[] = [];
  const push = (kind: 'ul' | 'ol', text: string) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last?.kind === kind) last.items.push(text);
    else out.push({ kind, items: [text] });
  };
  let gap = true;
  for (const raw of String(src || '').split('\n')) {
    if (!raw.trim()) {
      gap = true;
      continue;
    }
    const num = raw.match(NUMBER);
    const bul = !num && BULLET.test(raw);
    if (num) push('ol', raw.slice(num[0].length).trim());
    else if (bul || listMode) push('ul', raw.replace(BULLET, '').trim());
    else {
      const last = out[out.length - 1];
      if (gap || last?.kind !== 'p') out.push({ kind: 'p', lines: [raw.trim()] });
      else last.lines.push(raw.trim());
    }
    gap = false;
  }
  return out.filter((b) => (b.kind === 'p' ? b.lines.length : b.items.length));
}

/** Rich text as block HTML: paragraphs (line breaks kept) and lists. */
export function richHTML(src: string | undefined, listMode = false): string {
  return blocks(src, listMode)
    .map((b) =>
      b.kind === 'p'
        ? `<p>${b.lines.map(inlineHTML).join('<br>')}</p>`
        : `<${b.kind}>${b.items.map((x) => `<li>${inlineHTML(x)}</li>`).join('')}</${b.kind}>`,
    )
    .join('');
}

/** Rich text as plain text: markup removed, list items kept as "- " / "1. " lines. */
export function richPlain(src: string | undefined, listMode = false): string {
  return blocks(src, listMode)
    .map((b) =>
      b.kind === 'p'
        ? b.lines.map(plainInline).join('\n')
        : b.items.map((x, i) => `${b.kind === 'ol' ? `${i + 1}.` : '-'} ${plainInline(x)}`).join('\n'),
    )
    .join('\n\n');
}

/** List items with markup removed, one per entry, for checks and prompts. */
export const plainItems = (src: string | undefined): string[] =>
  blocks(src, true).flatMap((b) => (b.kind === 'p' ? b.lines : b.items)).map(plainInline).filter(Boolean);

/**
 * Comma-list fields (Skills). Normally one comma-separated line, as before. Bulleted or
 * numbered lines render as a list, and grouped lines ("**Languages:** Java, Go") stay lines.
 */
const hasList = (src: string) => {
  const bs = blocks(src);
  if (bs.some((b) => b.kind !== 'p')) return true;
  // Grouped lines such as "Languages: Java, Go" on each line stay as separate lines.
  const ls = bs.flatMap((b) => (b.kind === 'p' ? b.lines : [])).map(plainInline);
  return ls.length > 1 && ls.every((l) => /^[^,:]{1,40}:\s/.test(l));
};
export function commaHTML(src: string | undefined, cls = ''): string {
  const s = String(src || '');
  if (hasList(s)) return richHTML(s);
  const items = csv(s);
  return items.length ? `<p${cls ? ` class="${cls}"` : ''}>${inlineHTML(items.join(', '))}</p>` : '';
}
export function commaPlain(src: string | undefined): string {
  const s = String(src || '');
  return hasList(s) ? richPlain(s) : plainInline(csv(s).join(', '));
}
/** The separate items, markup removed, for counting and AI prompts. */
export const commaItems = (src: string | undefined): string[] => csv(richPlain(src).replace(/^(?:- |\d+\. )/gm, ''));

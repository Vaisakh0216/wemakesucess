/**
 * Converts between the rich editor's DOM and the stored markup (see shared/rich.ts).
 * Kept free of React so it can be unit tested with jsdom.
 */
import { blocks, inlineHTML } from './shared/rich';

/** Editor HTML for a stored value. List-mode fields always show as a list. */
export function toEditorHTML(value: string, list: boolean): string {
  const bs = blocks(value, list);
  if (!bs.length) return list ? '<ul><li><br></li></ul>' : '<div><br></div>';
  return bs
    .map((b, i) =>
      b.kind === 'p'
        ? (i ? '<div><br></div>' : '') + b.lines.map((l) => `<div>${inlineHTML(l) || '<br>'}</div>`).join('')
        : `<${b.kind}>${b.items.map((x) => `<li>${inlineHTML(x)}</li>`).join('')}</${b.kind}>`,
    )
    .join('');
}

const escText = (s: string) => s.replace(/ /g, ' ').replace(/[\\*_[\]]/g, (c) => `\\${c}`);

type Run = { text: string; b: boolean; i: boolean; u: boolean; href: string };

/** Flatten inline DOM into runs of text that share the same formatting. */
function runs(node: Node, fmt: Omit<Run, 'text'>, out: Run[]): Run[] {
  node.childNodes.forEach((n) => {
    if (n.nodeType === 3) return void out.push({ ...fmt, text: (n.textContent || '').replace(/\u00a0/g, ' ') });
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName;
    if (tag === 'BR') return void out.push({ ...fmt, text: '\n' });
    if (tag === 'UL' || tag === 'OL') return; // nested lists are handled as separate lines
    const st = el.style;
    const w = st?.fontWeight;
    runs(el, {
      b: fmt.b || tag === 'B' || tag === 'STRONG' || w === 'bold' || Number(w) >= 600,
      i: fmt.i || tag === 'I' || tag === 'EM' || st?.fontStyle === 'italic',
      u: fmt.u || tag === 'U' || /underline/.test(`${st?.textDecoration} ${st?.textDecorationLine}`),
      href: tag === 'A' ? el.getAttribute('href') || '' : fmt.href,
    }, out);
  });
  return out;
}

/**
 * Write runs as markup. Markers toggle (see shared/rich.ts), always sit against text rather
 * than spaces, and everything is closed at each line end and around links.
 */
function marks(rs: Run[]): string {
  let out = '';
  const on = { b: false, i: false, u: false };
  const set = (want: typeof on) => {
    let close = '';
    let open = '';
    if (on.u && !want.u) close += '__';
    // Closers hug the text before, openers the text after.
    close += '*'.repeat((on.i && !want.i ? 1 : 0) + (on.b && !want.b ? 2 : 0));
    open += '*'.repeat((!on.b && want.b ? 2 : 0) + (!on.i && want.i ? 1 : 0));
    if (want.u && !on.u) open += '__';
    on.b = want.b;
    on.i = want.i;
    on.u = want.u;
    if (close) {
      const tail = out.match(/\s*$/)![0];
      out = out.slice(0, out.length - tail.length) + close + tail;
    }
    return open;
  };
  const off = { b: false, i: false, u: false };
  for (const r of rs) {
    for (const [k, part] of r.text.split('\n').entries()) {
      if (k) {
        set(off);
        out += '\n';
      }
      if (!part) continue;
      const text = escText(part);
      if (!part.trim()) {
        out += text;
        continue;
      }
      const lead = text.match(/^\s*/)![0];
      const open = set(r);
      out += lead + open + text.slice(lead.length);
    }
  }
  set(off);
  return out;
}

function inline(node: Node): string {
  const all = runs(node, { b: false, i: false, u: false, href: '' }, []);
  let out = '';
  for (let k = 0; k < all.length; ) {
    const href = all[k].href;
    let j = k;
    while (j < all.length && all[j].href === href) j++;
    const md = marks(all.slice(k, j));
    if (href && md.trim()) {
      const lead = md.match(/^\s*/)![0];
      const tail = md.match(/\s*$/)![0];
      out += `${lead}[${md.trim().replace(/\n/g, ' ')}](${href.replace(/[()\s]/g, encodeURIComponent)})${tail}`;
    } else out += md;
    k = j;
  }
  return out;
}

/** A plain line must not start like a list item, or it would turn into one. */
const guard = (line: string) => line.replace(/^(\s*)-(\s)/, '$1\\-$2').replace(/^(\s*\d{1,3})([.)])(\s)/, '$1\\$2$3');

const BLOCK = /^(DIV|P|H[1-6]|BLOCKQUOTE|PRE|SECTION|ARTICLE)$/;

/** Read the editor DOM back into stored markup. */
export function fromEditorDOM(root: HTMLElement, list: boolean): string {
  const lines: string[] = [];
  let cur = '';
  let open = false;
  const flush = () => {
    if (open) lines.push(cur);
    cur = '';
    open = false;
  };
  const addLines = (s: string, prefix: (i: number) => string = () => '') => {
    s.split('\n').forEach((l, i) => {
      const t = l.trim();
      if (list) {
        if (t) lines.push(prefix(i) + guard(t));
      } else lines.push(t ? prefix(i) + (prefix(i) ? t : guard(t)) : '');
    });
  };
  const walkList = (el: HTMLElement) => {
    const ordered = el.tagName === 'OL';
    let n = 0;
    el.childNodes.forEach((li) => {
      if (li.nodeType !== 1) return;
      const item = li as HTMLElement;
      if (item.tagName === 'UL' || item.tagName === 'OL') return walkList(item);
      const text = inline(item).replace(/\n+/g, list ? '\n' : ' ').trim();
      const pre = () => (ordered ? `${++n}. ` : list ? '' : '- ');
      if (text) text.split('\n').forEach((t) => t.trim() && lines.push(pre() + guard(t.trim())));
      item.querySelectorAll(':scope > ul, :scope > ol').forEach((sub) => walkList(sub as HTMLElement));
    });
  };
  const walk = (parent: Node) => {
    parent.childNodes.forEach((n) => {
      const el = n as HTMLElement;
      if (n.nodeType === 1 && (el.tagName === 'UL' || el.tagName === 'OL')) {
        flush();
        walkList(el);
      } else if (n.nodeType === 1 && BLOCK.test(el.tagName)) {
        flush();
        if ([...el.children].some((c) => BLOCK.test(c.tagName) || c.tagName === 'UL' || c.tagName === 'OL')) walk(el);
        else {
          const s = inline(el).replace(/\n$/, '');
          addLines(s);
        }
      } else if (n.nodeType === 1 && el.tagName === 'BR') {
        if (open) flush();
        else lines.push('');
      } else {
        const wrapper = document.createElement('span');
        wrapper.appendChild(n.cloneNode(true));
        cur += inline(wrapper);
        open = true;
      }
    });
  };
  walk(root);
  flush();
  const joined = lines
    .flatMap((l) => (l.includes('\n') ? l.split('\n') : [l]))
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => !list || l.trim())
    .join('\n');
  return joined.replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
}

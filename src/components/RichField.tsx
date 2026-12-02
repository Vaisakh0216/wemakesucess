import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { fromEditorDOM, toEditorHTML } from '../richDom';
import { safeUrl } from '../shared/rich';
import { esc } from '../shared/text';

interface Props {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  span?: boolean;
  /** Every line is a list item (achievements, one-per-line fields). */
  list?: boolean;
}

type Cmd = 'bold' | 'italic' | 'underline' | 'insertUnorderedList' | 'insertOrderedList';
const EMPTY: Record<Cmd | 'link', boolean> = {
  bold: false,
  italic: false,
  underline: false,
  insertUnorderedList: false,
  insertOrderedList: false,
  link: false,
};

/**
 * A small WYSIWYG editor: bold, italic, underline, bulleted and numbered lists, links.
 * Uses the browser's own contenteditable editing (no library) and stores the result as
 * light markup in the same string field, so the preview, PDF, ATS checks and AI keep working.
 */
export function RichField({ label, value, onChange, placeholder, rows = 4, span, list = false }: Props) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const saved = useRef<Range | null>(null);
  const [active, setActive] = useState(EMPTY);
  const [focused, setFocused] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');

  // Show values that change from outside (AI, import, undo) without disturbing typing.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || value === last.current) return;
    el.innerHTML = toEditorHTML(value, list);
    last.current = value;
  }, [value, list]);

  const inside = () => {
    const sel = getSelection();
    return !!(sel && sel.rangeCount && ref.current?.contains(sel.anchorNode));
  };
  const refresh = useCallback(() => {
    if (!inside()) return;
    const q = (c: Cmd) => {
      try {
        return document.queryCommandState(c);
      } catch {
        return false;
      }
    };
    const node = getSelection()?.anchorNode;
    const elOf = node && (node.nodeType === 1 ? (node as Element) : node.parentElement);
    setActive({
      bold: q('bold'),
      italic: q('italic'),
      underline: q('underline'),
      insertUnorderedList: q('insertUnorderedList'),
      insertOrderedList: q('insertOrderedList'),
      link: !!elOf?.closest('a'),
    });
  }, []);
  useEffect(() => {
    document.addEventListener('selectionchange', refresh);
    return () => document.removeEventListener('selectionchange', refresh);
  }, [refresh]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const v = fromEditorDOM(el, list);
    if (v !== last.current) {
      last.current = v;
      onChange(v);
    }
  };

  const run = (cmd: Cmd) => {
    ref.current?.focus();
    if (list && cmd === 'insertUnorderedList' && !active.insertOrderedList) return; // already bullets
    if (list && cmd === 'insertOrderedList' && active.insertOrderedList) cmd = 'insertUnorderedList';
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(cmd);
    emit();
    refresh();
  };

  const openLink = () => {
    const sel = getSelection();
    saved.current = sel && sel.rangeCount && inside() ? sel.getRangeAt(0).cloneRange() : null;
    const node = sel?.anchorNode;
    const a = node && (node.nodeType === 1 ? (node as Element) : node.parentElement)?.closest('a');
    setUrl(a?.getAttribute('href') ?? '');
    setLinkOpen(true);
  };
  const restore = () => {
    ref.current?.focus();
    const sel = getSelection();
    if (saved.current && sel) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
  };
  const applyLink = () => {
    const href = safeUrl(url);
    setLinkOpen(false);
    restore();
    if (!href) return;
    const sel = getSelection();
    if (sel && !sel.isCollapsed) document.execCommand('createLink', false, href);
    else document.execCommand('insertHTML', false, `<a href="${esc(href)}">${esc(url.trim())}</a>&nbsp;`);
    emit();
  };
  const removeLink = () => {
    setLinkOpen(false);
    restore();
    const sel = getSelection();
    const node = sel?.anchorNode;
    const a = node && (node.nodeType === 1 ? (node as Element) : node.parentElement)?.closest('a');
    if (a && sel) {
      const r = document.createRange();
      r.selectNodeContents(a);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    document.execCommand('unlink');
    emit();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openLink();
    }
  };

  // Paste as plain text so Word and web formatting (fonts, colours, tables) never reach the resume.
  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    if (!text) return;
    const html = text
      .split('\n')
      .map((l) => esc(l))
      .join('<br>');
    document.execCommand('insertHTML', false, html);
    emit();
    // A multi-line paste into a list becomes one item per line.
    if (list && text.includes('\n') && ref.current) {
      ref.current.innerHTML = toEditorHTML(last.current ?? '', list);
      const sel = getSelection();
      const r = document.createRange();
      r.selectNodeContents(ref.current);
      r.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  };

  // Tidy the markup when leaving the field (e.g. a list the browser turned into plain lines).
  const onBlur = (e: React.FocusEvent) => {
    const el = ref.current;
    if (!el) return;
    emit();
    // Moving into the link box keeps the selection's nodes alive so the link lands on it.
    if (e.relatedTarget && el.parentElement?.contains(e.relatedTarget as Node)) return;
    setFocused(false);
    const canon = toEditorHTML(last.current ?? '', list);
    if (el.innerHTML !== canon) el.innerHTML = canon;
  };

  const btn = (key: Cmd | 'link', title: string, glyph: React.ReactNode, onClick: () => void) => (
    <button
      type="button"
      className="rte-btn"
      title={title}
      aria-label={title}
      aria-pressed={active[key]}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {glyph}
    </button>
  );
  const mod = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

  return (
    <div className={`field rte${focused ? ' is-focus' : ''}`} style={span ? { gridColumn: '1 / -1' } : undefined}>
      <label id={`${id}-l`} onClick={() => ref.current?.focus()}>
        {label}
      </label>
      <div className="rte-box">
        <div className="rte-bar" role="toolbar" aria-label={`Format ${label}`}>
          {btn('bold', `Bold (${mod}B)`, <b>B</b>, () => run('bold'))}
          {btn('italic', `Italic (${mod}I)`, <i>I</i>, () => run('italic'))}
          {btn('underline', `Underline (${mod}U)`, <u>U</u>, () => run('underline'))}
          <span className="rte-sep" />
          {btn('insertUnorderedList', 'Bulleted list', <ListIcon />, () => run('insertUnorderedList'))}
          {btn('insertOrderedList', 'Numbered list', <NumIcon />, () => run('insertOrderedList'))}
          <span className="rte-sep" />
          {btn('link', `Link (${mod}K)`, <LinkIcon />, openLink)}
        </div>
        {linkOpen && (
          <div className="rte-link">
            <input
              autoFocus
              type="url"
              inputMode="url"
              value={url}
              placeholder="Paste a link, e.g. github.com/you"
              aria-label="Link address"
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.preventDefault(), applyLink());
                if (e.key === 'Escape') (e.preventDefault(), setLinkOpen(false), restore());
              }}
            />
            <button type="button" className="btn small primary" onClick={applyLink}>
              {active.link ? 'Update' : 'Add link'}
            </button>
            {active.link && (
              <button type="button" className="btn small ghost" onClick={removeLink}>
                Remove
              </button>
            )}
          </div>
        )}
        <div
          ref={ref}
          className={`rte-input${list ? ' is-list' : ''}`}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-labelledby={`${id}-l`}
          data-placeholder={placeholder}
          data-empty={!value.trim() || undefined}
          spellCheck
          style={{ minHeight: `${Math.max(2, rows) * 1.45 + 1.1}em` }}
          onInput={emit}
          onFocus={() => setFocused(true)}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
        />
      </div>
    </div>
  );
}

const svg = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true } as const;
const ListIcon = () => (
  <svg {...svg}>
    <circle cx="2.5" cy="4" r=".9" fill="currentColor" stroke="none" />
    <circle cx="2.5" cy="8" r=".9" fill="currentColor" stroke="none" />
    <circle cx="2.5" cy="12" r=".9" fill="currentColor" stroke="none" />
    <path d="M6 4h8M6 8h8M6 12h8" strokeLinecap="round" />
  </svg>
);
const NumIcon = () => (
  <svg {...svg}>
    <text x="0.5" y="6" fontSize="5.5" fill="currentColor" stroke="none" fontFamily="system-ui" fontWeight="700">1</text>
    <text x="0.5" y="13.5" fontSize="5.5" fill="currentColor" stroke="none" fontFamily="system-ui" fontWeight="700">2</text>
    <path d="M6 4h8M6 8h8M6 12h8" strokeLinecap="round" />
  </svg>
);
const LinkIcon = () => (
  <svg {...svg}>
    <path d="M6.6 9.4a2.8 2.8 0 0 0 4 0l2.2-2.2a2.8 2.8 0 0 0-4-4l-.8.8M9.4 6.6a2.8 2.8 0 0 0-4 0L3.2 8.8a2.8 2.8 0 0 0 4 4l.8-.8" strokeLinecap="round" />
  </svg>
);

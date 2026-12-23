import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { coverHTML, type CoverLetter } from '../shared/cover';
import { resumeHTML } from '../shared/render';
import type { Resume } from '../shared/resume';
import { openSheetLink } from '../sheetLinks';

const PAGE_W = 794; // A4 at 96 dpi
const PAGE_H = 1123;
const PX_PER_MM = 96 / 25.4;
const GAP = 80; // space between fragments; any value works, it is never shown

interface Props {
  resume?: Resume;
  cover?: CoverLetter;
  /** e.g. "Download PDF · ₹299" */
  downloadLabel: string;
  onDownload: () => void;
  onClose: () => void;
  /** Not paid yet: watermark the pages and stop text selection. */
  watermark?: boolean;
}

/**
 * The finished document: separate A4 pages with the PDF's margins and page breaks,
 * and none of the editor's guides or ATS pins.
 *
 * The browser splits the text into pages with CSS columns, one column per page, so
 * breaks honour the same rules as printing (an entry or heading is not split across
 * pages). Each page then shows its own column.
 */
export function FinalPreview({ resume, cover, downloadLabel, onDownload, onClose, watermark }: Props) {
  const html = useMemo(() => (cover ? coverHTML(cover) : resume ? resumeHTML(resume) : ''), [resume, cover]);
  const doc = cover ?? resume;
  const margin = doc?.layout.margin ?? 14;
  // Same margins as the PDF (document.ts) and the editor preview.
  const padY = Math.round(margin * PX_PER_MM);
  const padX = Math.round((margin + (cover ? 2 : 1)) * PX_PER_MM);
  const w = PAGE_W - 2 * padX;
  const h = PAGE_H - 2 * padY;

  const body = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [pages, setPages] = useState(1);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const measure = () => {
      if (flow.current) setPages(Math.max(1, Math.round((flow.current.scrollWidth + GAP) / (w + GAP))));
      if (body.current) setScale(Math.min(1, (body.current.clientWidth - 32) / PAGE_W));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (body.current) ro.observe(body.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [html, w, h]);

  // Esc closes; the page behind does not scroll while the preview is open.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus();
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  const columns = (ref?: React.Ref<HTMLDivElement>, i = 0) => (
    <div
      ref={ref}
      className="fp-flow"
      style={{ width: w, height: h, columnWidth: w, columnGap: GAP, transform: `translateX(${-i * (w + GAP)}px)` }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );

  return (
    <div className="fp" role="dialog" aria-modal="true" aria-label="Preview of your finished document">
      <div className="fp-bar">
        <button ref={closeBtn} className="btn fp-close" type="button" onClick={onClose}>
          ← Back to editing
        </button>
        <span className="fp-info">
          {pages} {pages === 1 ? 'page' : 'pages'} · A4 · exactly as the PDF{watermark && ', without the watermark'}
        </span>
        <button className="btn primary" type="button" onClick={onDownload}>
          {downloadLabel}
        </button>
      </div>
      <div className="fp-body" ref={body} onClick={openSheetLink}>
        {Array.from({ length: pages }, (_, i) => (
          <div key={i} className="fp-slot" style={{ width: PAGE_W * scale, height: PAGE_H * scale }}>
            <div className={'fp-page' + (watermark ? ' no-copy' : '')} style={{ transform: `scale(${scale})` }} aria-label={`Page ${i + 1} of ${pages}`}>
              <div className="fp-area" style={{ left: padX, top: padY, width: w, height: h }} aria-hidden={i > 0 || undefined}>
                {columns(i === 0 ? flow : undefined, i)}
              </div>
              {watermark && <div className="wm" aria-hidden="true" />}
            </div>
            {pages > 1 && <span className="fp-num">{i + 1} / {pages}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

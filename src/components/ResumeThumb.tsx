import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { coverHTML, type CoverLetter } from '../shared/cover';
import { resumeHTML } from '../shared/render';
import type { Resume } from '../shared/resume';

const PX_PER_MM = 96 / 25.4;

/**
 * A real, scaled-down render of a resume's first page (same HTML as the PDF).
 * Fills its container's width, up to `max` pixels.
 */
export function ResumeThumb({ resume, cover, max = 260 }: { resume?: Resume; cover?: CoverLetter; max?: number }) {
  const html = useMemo(() => (cover ? coverHTML(cover) : resume ? resumeHTML(resume) : ''), [resume, cover]);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(max);

  useLayoutEffect(() => {
    const el = box.current?.parentElement;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      setWidth(Math.max(80, Math.min(max, inner)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [max]);

  const scale = width / 794;
  // Same page margins as the preview and PDF, so header bands line up with the page edge.
  const m = (cover ?? resume)?.layout.margin ?? 14;
  const padding = `${Math.round(m * PX_PER_MM)}px ${Math.round((m + (cover ? 2 : 1)) * PX_PER_MM)}px`;
  return (
    <div ref={box} className="rthumb" style={{ width, height: 1123 * scale }} aria-hidden="true">
      <div className="sheet" style={{ transform: `scale(${scale})`, height: 1123, overflow: 'hidden', padding }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { track } from '../analytics';
import { useMarket } from '../market';
import { fetchStats, fetchTestimonials, roundCount, type Testimonial } from '../proof';
import { navigate } from '../router';
import { examplesFor } from '../shared/examples';
import { TEMPLATES } from '../shared/resume';
import { ResumeThumb } from './ResumeThumb';

/** "1,250+ resumes finished on aiBuildCV", from real data. Hidden until there are 100. */
export function ResumeCounter() {
  const [n, setN] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetchStats().then((s) => live && setN(s ? roundCount(s.resumes) : null));
    return () => {
      live = false;
    };
  }, []);
  if (!n) return null;
  return (
    <p className="proof-count">
      <b>{n}</b> resumes finished on aiBuildCV
    </p>
  );
}

/** Finished example resumes for common roles, scrolled sideways. Made-up people, labelled as examples. */
export function ExampleCarousel() {
  const market = useMarket() ?? 'in';
  const list = examplesFor(market);
  const row = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    const el = row.current;
    if (el) el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: 'smooth' });
  };
  const start = (id: string, template: string) => {
    track('example_pick', { ex: id });
    navigate(id === 'sample' ? `/new?template=${encodeURIComponent(template)}` : `/new?example=${encodeURIComponent(id)}`);
  };
  return (
    <div className="examples">
      <div className="ex-row" ref={row} role="list">
        {list.map((e) => (
          <div className="ex-card" role="listitem" key={e.id}>
            <button type="button" className="ex-img" onClick={() => start(e.id, e.resume.template)} aria-label={`Start from the ${e.label} example`}>
              <span className="ex-badge">Example</span>
              <ResumeThumb resume={e.resume} max={230} />
              <span className="tcard-cta">Start from this</span>
            </button>
            <b>{e.label}</b>
            <span>{TEMPLATES.find((t) => t.id === e.resume.template)?.name} template</span>
          </div>
        ))}
      </div>
      <div className="ex-nav">
        <button type="button" className="icon-btn" aria-label="Previous examples" onClick={() => scroll(-1)}>
          ←
        </button>
        <button type="button" className="icon-btn" aria-label="More examples" onClick={() => scroll(1)}>
          →
        </button>
      </div>
      <p className="fine muted">Examples with made-up names and details. Your own resume is never shown to anyone.</p>
    </div>
  );
}

/** Approved reviews from paying customers (first name, role and city only). Nothing shows until there is one. */
export function Testimonials() {
  const [list, setList] = useState<Testimonial[]>([]);
  useEffect(() => {
    let live = true;
    fetchTestimonials().then((r) => live && setList(r));
    return () => {
      live = false;
    };
  }, []);
  if (!list.length) return null;
  return (
    <section className="band alt" id="reviews">
      <h2>What our users say</h2>
      <p className="lead">Reviews from people who downloaded their resume, shared with their permission.</p>
      <ul className="reviews">
        {list.map((t, i) => (
          <li key={i}>
            <span className="stars" aria-label={`${t.rating} out of 5`}>
              {'★'.repeat(t.rating)}
              <span className="off">{'★'.repeat(5 - t.rating)}</span>
            </span>
            <p>“{t.body}”</p>
            <span className="who">{[t.name, t.role, t.city].filter(Boolean).join(' · ') || 'aiBuildCV user'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

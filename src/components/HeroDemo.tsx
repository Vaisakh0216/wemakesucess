import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { priceLabel } from '../config';

/**
 * Landing hero: a looping, three-scene product demo in a browser frame.
 * 1. AI rewrites a weak bullet, and it lands in the resume.
 * 2. An ATS scans the resume and pulls out each field.
 * 3. The ATS check fills to 100 and the PDF is ready.
 * Decorative (aria-hidden content); the step buttons below let people jump between scenes.
 */

const SCENES = [
  { label: 'Write with AI', secs: 8 },
  { label: 'How an ATS reads it', secs: 7.5 },
  { label: 'Pass the ATS check', secs: 7 },
];

const DRAFT = 'worked on checkout system and made it faster';
const BETTER = 'Rebuilt the checkout service in Go, cutting p95 latency from 820 ms to 490 ms for 2M orders a month';

const FIELDS: [string, string][] = [
  ['Name', 'Ananya Krishnan'],
  ['Job title', 'Senior Software Engineer'],
  ['Contact', 'ananya.k@example.com · +91 98450 12345'],
  ['Experience', '2 roles · 6 years'],
  ['Skills', 'Java, Go, Kafka, PostgreSQL, AWS'],
  ['Education', 'B.Tech, NIT Calicut'],
];

const CHECKS = [
  'Name, email and phone found',
  'Target job title under your name',
  'Summary is a readable length',
  'Every role has dates',
  'Bullets start with action verbs',
  'Results backed by numbers',
  'Single column, standard headings',
];

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function HeroDemo() {
  const [scene, setScene] = useState(0);
  const [t, setT] = useState(0); // seconds into the current scene
  const still = useRef(false);
  const paused = useRef(false);

  useEffect(() => {
    still.current = reduced();
    if (still.current) {
      setT(99);
      return;
    }
    const id = setInterval(() => {
      if (paused.current || document.hidden) return;
      setT((x) => x + 0.1);
    }, 100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!still.current && t >= SCENES[scene].secs) {
      setScene((s) => (s + 1) % SCENES.length);
      setT(0);
    }
  }, [t, scene]);

  const go = (n: number) => {
    setScene(n);
    setT(still.current ? 99 : 0);
  };

  return (
    <div
      className="hero-demo"
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
    >
      <div className="browser" aria-hidden="true">
        <div className="browser-bar">
          <span className="dots">
            <i />
            <i />
            <i />
          </span>
          <span className="url">wemakesucess.com/edit</span>
        </div>
        <div className={`demo scene-${scene}`} key={scene}>
          {scene === 0 && <AiScene t={t} />}
          {scene === 1 && <ScanScene t={t} />}
          {scene === 2 && <ScoreScene t={t} />}
        </div>
      </div>
      <div className="demo-steps" role="group" aria-label="Product demo">
        {SCENES.map((s, n) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={scene === n}
            onClick={() => go(n)}
            style={{ '--p': scene === n ? Math.min(1, t / s.secs) : 0 } as CSSProperties}
          >
            <span className="step-n">{n + 1}</span>
            <span className="step-label">{s.label}</span>
            <span className="step-bar" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Scene 1: weak draft → AI suggestion typed out → lands in the resume. */
function AiScene({ t }: { t: number }) {
  const thinking = t >= 1.4 && t < 2.4;
  const typed = t < 2.4 ? '' : BETTER.slice(0, Math.floor((t - 2.4) * 34));
  const done = typed.length >= BETTER.length;
  const applied = done && t >= 5.9;
  return (
    <>
      <div className="demo-pane panel">
        <p className="demo-kicker">Experience · Kiranakart</p>
        <div className="demo-field">
          <span className="demo-label">Your words</span>
          <p className={applied ? 'draft gone' : 'draft'}>{DRAFT}</p>
        </div>
        <span className={'ai-btn' + (t >= 0.6 && t < 1.6 ? ' press' : '') + (thinking ? ' busy' : '')}>
          ✦ {thinking ? 'Writing…' : 'Improve with AI'}
        </span>
        <div className={'demo-field ai' + (t >= 2.2 ? ' show' : '')}>
          <span className="demo-label">AI suggestion</span>
          <p>
            {typed}
            {!done && t >= 2.4 && <span className="caret" />}
          </p>
        </div>
        <span className={'demo-toast' + (applied ? ' show' : '')}>✓ Added to your resume</span>
      </div>
      <div className="demo-pane sheet-pane">
        <MiniSheet bullet={applied ? BETTER : DRAFT} flash={applied} />
      </div>
    </>
  );
}

/** Scene 2: a scan line runs down the page while the parsed fields fill in. */
function ScanScene({ t }: { t: number }) {
  return (
    <>
      <div className="demo-pane sheet-pane">
        <MiniSheet bullet={BETTER} scanning />
      </div>
      <div className="demo-pane panel">
        <p className="demo-kicker">What the ATS reads</p>
        <ul className="parsed">
          {FIELDS.map(([k, v], n) => (
            <li key={k} className={t >= 0.6 + n * 0.75 ? 'show' : ''}>
              <span className="tick">✓</span>
              <b>{k}</b>
              <span>{v}</span>
            </li>
          ))}
        </ul>
        <p className={'demo-note' + (t >= 5.4 ? ' show' : '')}>One column, read top to bottom, nothing scrambled.</p>
      </div>
    </>
  );
}

/** Scene 3: checks tick off, the score ring fills, the PDF is ready. */
function ScoreScene({ t }: { t: number }) {
  const ticked = Math.max(0, Math.min(CHECKS.length, Math.floor((t - 0.3) / 0.5)));
  const score = Math.round(Math.min(1, Math.max(0, (t - 0.3) / (CHECKS.length * 0.5))) * 100);
  return (
    <>
      <div className="demo-pane panel">
        <div className="score-row">
          <span className="ring" style={{ '--p': score } as CSSProperties}>
            <b>{score}</b>
          </span>
          <div>
            <p className="demo-kicker">ATS check</p>
            <b className="score-msg">{score >= 100 ? 'Ready to apply' : 'Checking your resume…'}</b>
          </div>
        </div>
        <ul className="checks">
          {CHECKS.map((c, n) => (
            <li key={c} className={n < ticked ? 'ok' : ''}>
              <span className="tick">✓</span>
              {c}
            </li>
          ))}
        </ul>
      </div>
      <div className="demo-pane sheet-pane">
        <MiniSheet bullet={BETTER} />
        <span className={'pdf-btn' + (score >= 100 ? ' show' : '')}>⇩ Download PDF · {priceLabel}</span>
      </div>
    </>
  );
}

/** A small, readable stand-in for a single-column resume page. */
function MiniSheet({ bullet, flash, scanning }: { bullet: string; flash?: boolean; scanning?: boolean }) {
  return (
    <div className={'mini-sheet' + (scanning ? ' scanning' : '')}>
      {scanning && <span className="scan-beam" />}
      <b className="ms-name">Ananya Krishnan</b>
      <span className="ms-title">Senior Software Engineer</span>
      <span className="ms-contact">ananya.k@example.com · +91 98450 12345 · Bengaluru</span>
      <span className="ms-h">Summary</span>
      <span className="ms-p">Backend engineer with 6 years building payment and logistics platforms in Java and Go.</span>
      <span className="ms-h">Experience</span>
      <span className="ms-role">
        <b>Senior Software Engineer</b>, Kiranakart <i>2022 – Present</i>
      </span>
      <span className={'ms-li' + (flash ? ' flash' : '')}>{bullet}</span>
      <span className="ms-li">Designed UPI and card retries that recovered ₹1.2 Cr in failed orders per quarter</span>
      <span className="ms-role">
        <b>Software Engineer</b>, Routewise Logistics <i>2019 – 2022</i>
      </span>
      <span className="ms-li">Built a route-optimisation API serving 3,000 delivery partners daily</span>
      <span className="ms-h">Skills</span>
      <span className="ms-p">Java, Go, Spring Boot, Kafka, PostgreSQL, Docker, AWS</span>
      <span className="ms-h">Education</span>
      <span className="ms-p">B.Tech, Computer Science, NIT Calicut · 2015 – 2019</span>
    </div>
  );
}

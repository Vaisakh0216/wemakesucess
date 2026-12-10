import { useEffect, useRef } from 'react';
import type { AtsReport } from '../shared/ats';
import { scoreBand } from '../shared/ats';
import { CategoryBars, FixList, KeywordChips, ScoreDial } from './AtsReportView';

export function ScoreRing({ pct }: { pct: number }) {
  const col = pct >= 80 ? 'var(--good)' : pct >= 60 ? 'var(--warn)' : 'var(--bad)';
  return (
    <span className="ring" style={{ background: `conic-gradient(${col} ${pct}%, var(--line) 0)` }}>
      <span>{pct}</span>
    </span>
  );
}

type Fix = AtsReport['fixes'][number];

/**
 * The editor's ATS report: the same full report as the uploaded-CV check (score
 * dial, categories, fixes ranked by points), live as the resume changes, plus a
 * job description box for keyword matching. Tapping a fix closes it and opens
 * that section of the form.
 */
export function AtsReportScreen({
  report,
  name,
  jd,
  onJd,
  onFix,
  onClose,
}: {
  report: AtsReport;
  name: string;
  jd: string;
  onJd: (jd: string) => void;
  onFix: (section: NonNullable<Fix['section']>) => void;
  onClose: () => void;
}) {
  const jdRef = useRef<HTMLTextAreaElement>(null);
  const n = report.score;
  const issues = report.fixes.length;
  const first = name.trim().split(/\s+/)[0] ?? '';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const fix = (f: Fix) => {
    if (f.action === 'jd') {
      jdRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      jdRef.current?.focus({ preventScroll: true });
      return;
    }
    if (f.section) onFix(f.section);
  };

  return (
    <div className="ats-screen" role="dialog" aria-modal="true" aria-labelledby="atsTitle">
      <div className="ats-screen-bar">
        <b>ATS report</b>
        <span className="muted small">Live: updates as you edit</span>
        <button className="btn small" type="button" onClick={onClose}>
          Back to editing
        </button>
      </div>
      <div className="ats-screen-body">
        <section className="check-report in-editor">
          <div className="report-top">
            <ScoreDial score={n} />
            <div>
              <h1 id="atsTitle">
                {first ? `${first}, your` : 'Your'} ATS score is {n}
              </h1>
              <p className={'band-label ' + (n >= 80 ? 'good' : n >= 60 ? 'warn' : 'bad')}>{scoreBand(n)}</p>
              <p className="muted">
                {issues
                  ? `Fix the ${issues} ${issues === 1 ? 'item' : 'items'} below to raise it. Tap one to go straight to it.`
                  : 'Your resume passes every check for this job description.'}
              </p>
            </div>
          </div>
          <div className="report-grid">
            <div className="report-card">
              <h4>Score by category</h4>
              <CategoryBars report={report} />
            </div>
            <div className="report-card">
              <FixList report={report} onFix={fix} />
            </div>
            <div className="report-card jd-card">
              <h4>Match a job description</h4>
              <p className="muted small">
                Paste the job ad you are applying to. Keyword match is the biggest single part of an ATS score.
              </p>
              <textarea
                ref={jdRef}
                id="atsJd"
                rows={5}
                maxLength={8000}
                placeholder="Paste the job description here"
                value={jd}
                onChange={(e) => onJd(e.target.value)}
              />
              {jd.trim() && jd.trim().length < 80 && <p className="muted small">Paste a little more of the job ad to match keywords.</p>}
              <KeywordChips report={report} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

import { useState } from 'react';
import type { AtsReport } from '../shared/ats';
import { scoreBand } from '../shared/ats';
import { CategoryBars, FixList, KeywordChips } from './AtsReportView';

export function ScoreRing({ pct }: { pct: number }) {
  const col = pct >= 80 ? 'var(--good)' : pct >= 60 ? 'var(--warn)' : 'var(--bad)';
  return (
    <span className="ring" style={{ background: `conic-gradient(${col} ${pct}%, var(--line) 0)` }}>
      <span>{pct}</span>
    </span>
  );
}

/**
 * Live ATS score in the editor: score by category, what to fix (biggest gain
 * first, each jumps to its section), and an optional job description to match.
 */
export function AtsPanel({
  report,
  jd,
  onJd,
  onFix,
  onClose,
}: {
  report: AtsReport;
  jd: string;
  onJd: (jd: string) => void;
  onFix: (section: NonNullable<AtsReport['fixes'][number]['section']>) => void;
  onClose: () => void;
}) {
  const [jdOpen, setJdOpen] = useState(!!jd);
  const pct = report.score;
  return (
    <div className="ats-panel" id="atsPanel" role="region" aria-label="ATS score">
      <div className="ats-head">
        <ScoreRing pct={pct} />
        <div>
          <h3>
            ATS score {pct}/100 <span className={'band-label ' + (pct >= 80 ? 'good' : pct >= 60 ? 'warn' : 'bad')}>{scoreBand(pct)}</span>
          </h3>
          <p className="muted small">Updates as you type. Tap a fix to jump to it.</p>
        </div>
        <button className="icon-btn" type="button" aria-label="Close ATS score" onClick={onClose}>
          ✕
        </button>
      </div>
      <CategoryBars report={report} />
      <FixList report={report} onFix={onFix} />
      <div className="jd-box">
        {jdOpen ? (
          <div className="field">
            <label htmlFor="atsJd">Job description (optional)</label>
            <textarea
              id="atsJd"
              rows={4}
              maxLength={8000}
              placeholder="Paste the job ad to see which keywords you are missing"
              value={jd}
              onChange={(e) => onJd(e.target.value)}
            />
          </div>
        ) : (
          <button type="button" className="btn ghost small" onClick={() => setJdOpen(true)}>
            + Match against a job description
          </button>
        )}
        <KeywordChips report={report} />
      </div>
    </div>
  );
}

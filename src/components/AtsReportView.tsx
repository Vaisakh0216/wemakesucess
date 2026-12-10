import type { AtsReport } from '../shared/ats';
import { scoreBand } from '../shared/ats';

const tone = (n: number) => (n >= 80 ? 'good' : n >= 60 ? 'warn' : 'bad');

/** Big score dial. `hidden` shows a locked dial with no number. */
export function ScoreDial({ score, hidden = false, size = 132 }: { score: number; hidden?: boolean; size?: number }) {
  const p = hidden ? 62 : score;
  return (
    <div
      className={'dial ' + (hidden ? 'locked' : tone(score))}
      style={{ width: size, height: size, ['--p' as string]: p }}
      role="img"
      aria-label={hidden ? 'ATS score locked' : `ATS score ${score} out of 100`}
    >
      <div className="dial-in">
        {hidden ? (
          <>
            <b aria-hidden="true">??</b>
            <span>locked</span>
          </>
        ) : (
          <>
            <b>{score}</b>
            <span>/ 100</span>
          </>
        )}
      </div>
    </div>
  );
}

/** Score by category, as bars. */
export function CategoryBars({ report, locked = false }: { report: AtsReport; locked?: boolean }) {
  return (
    <ul className="cat-bars">
      {report.categories.map((c) => (
        <li key={c.id}>
          <span className="cat-name">{c.name}</span>
          <span className={'cat-bar' + (locked ? ' locked' : '')} aria-hidden="true">
            <i className={locked ? '' : tone(c.pct)} style={{ width: `${locked ? 30 + ((c.name.length * 13) % 55) : Math.max(4, c.pct)}%` }} />
          </span>
          <span className="cat-pct">{locked ? '🔒' : `${c.pct}%`}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * What to fix, biggest gain first. `onFix` makes each item a button (the editor
 * jumps to the section). With `locked`, the details are blurred out.
 */
export function FixList({
  report,
  locked = false,
  onFix,
  showPassed = true,
}: {
  report: AtsReport;
  locked?: boolean;
  onFix?: (section: NonNullable<AtsReport['fixes'][number]['section']>) => void;
  showPassed?: boolean;
}) {
  const passed = report.checks.filter((c) => c.ok && c.pass);
  return (
    <div className="fixes">
      {report.fixes.length > 0 && (
        <>
          <h4>
            {report.fixes.length} {report.fixes.length === 1 ? 'thing' : 'things'} to fix
            {!locked && <span className="muted"> · up to +{Math.min(100 - report.score, report.fixes.reduce((a, f) => a + f.gain, 0))} points</span>}
          </h4>
          <ol className={'fix-list' + (locked ? ' locked' : '')} aria-hidden={locked || undefined}>
            {report.fixes.map((f, i) => {
              const body = (
                <>
                  <span className="gain">+{f.gain}</span>
                  <span className="fix-text">
                    <small>{f.got > 0 ? 'Partly done · ' : ''}{catLabel(f.cat)}</small>
                    {locked ? scramble(f.fix) : f.fix}
                  </span>
                  {onFix && f.section && <span className="go" aria-hidden="true">›</span>}
                </>
              );
              return (
                <li key={i}>
                  {onFix && f.section && !locked ? (
                    <button type="button" onClick={() => onFix(f.section!)}>
                      {body}
                    </button>
                  ) : (
                    <div>{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
      {showPassed && !locked && passed.length > 0 && (
        <details className="passed">
          <summary>{passed.length} checks passed</summary>
          <ul>
            {passed.map((c, i) => (
              <li key={i}>
                <span className="tick" aria-hidden="true">✓</span>
                {c.pass}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function KeywordChips({ report }: { report: AtsReport }) {
  if (!report.keywords) return null;
  const { found, missing } = report.keywords;
  return (
    <div className="kw">
      <h4>Job description keywords</h4>
      <p className="muted small">
        {found.length} of {found.length + missing.length} found in your resume. Add the missing ones where they are true for you.
      </p>
      <div className="kw-chips">
        {missing.map((k) => (
          <span key={'m' + k} className="kw-chip miss">
            + {k}
          </span>
        ))}
        {found.map((k) => (
          <span key={'f' + k} className="kw-chip hit">
            ✓ {k}
          </span>
        ))}
      </div>
    </div>
  );
}

export const bandLabel = (n: number) => scoreBand(n);

function catLabel(c: string) {
  return (
    {
      format: 'Readability',
      contact: 'Contact',
      sections: 'Sections',
      impact: 'Achievements',
      length: 'Wording',
      match: 'Keywords',
    } as Record<string, string>
  )[c];
}

/** Locked text keeps its shape (so the blur looks real) but not its words. */
function scramble(s: string) {
  return s.replace(/[A-Za-z0-9]/g, (_ch, i) => 'xkqmzrtwvpl'[(i * 7) % 11]);
}

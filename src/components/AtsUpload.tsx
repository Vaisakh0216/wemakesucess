import { useRef, useState } from 'react';
import { track } from '../analytics';
import { saveCheck } from '../checks';
import { fileToText, IMPORT_ACCEPT } from '../importFile';
import { currentMarket } from '../market';
import { navigate } from '../router';
import { atsReport } from '../shared/ats';
import { parseResumeText } from '../shared/parse';
import { TEMPLATES } from '../shared/resume';

/**
 * "Check my ATS score": pick a PDF or Word CV (read in the browser, never
 * uploaded), optionally paste a job description, and get scored on /ats-check/:id.
 */
export function AtsUpload({ id = 'atsFile' }: { id?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [jdOpen, setJdOpen] = useState(false);
  const [jd, setJd] = useState('');

  const run = async (file: File | undefined) => {
    if (!file || busy) return;
    setErr(null);
    setBusy(true);
    try {
      const text = await fileToText(file);
      const parsed = parseResumeText(text);
      const t = TEMPLATES[0];
      const data = { ...parsed, template: t.id, font: t.font, market: parsed.market === 'ae' ? ('ae' as const) : currentMarket() };
      const report = atsReport(data, { text, jd });
      const check = saveCheck({
        id: crypto.randomUUID(),
        title: file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'My CV',
        fileName: file.name.slice(0, 120),
        createdAt: new Date().toISOString(),
        data,
        jd: jd.trim().slice(0, 8000),
        report,
      });
      track('ats_check_upload', { type: file.name.split('.').pop()?.toLowerCase() ?? '', jd: !!jd.trim(), score: report.score }, check.id);
      navigate(`/ats-check/${check.id}?new=1`);
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'That file could not be read.');
      track('ats_check_failed', { type: file.name.split('.').pop()?.toLowerCase() ?? '', r: (x instanceof Error ? x.message : String(x)).slice(0, 140) });
      setBusy(false);
    }
  };

  return (
    <div className="ats-upload">
      <div
        className={'dropzone big' + (over ? ' over' : '') + (busy ? ' busy' : '')}
        role="button"
        tabIndex={0}
        aria-busy={busy}
        aria-label="Upload your resume to check its ATS score"
        onClick={() => !busy && input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), !busy && input.current?.click())}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          run(e.dataTransfer.files?.[0]);
        }}
      >
        <span className="dz-icon" aria-hidden="true">
          {busy ? <span className="spinner" /> : '⇪'}
        </span>
        <b>{busy ? 'Reading your resume…' : 'Upload your resume'}</b>
        {!busy && <span className="muted">PDF or Word (.docx). Read on your phone, never uploaded to a server.</span>}
        {!busy && <span className="btn primary dz-btn">Check my ATS score</span>}
      </div>
      {jdOpen ? (
        <div className="field jd-field">
          <label htmlFor={id + 'Jd'}>Job description (optional)</label>
          <textarea
            id={id + 'Jd'}
            rows={4}
            maxLength={8000}
            placeholder="Paste the job ad to see which keywords your resume is missing"
            value={jd}
            onChange={(e) => setJd(e.target.value)}
          />
        </div>
      ) : (
        <button type="button" className="btn ghost small jd-toggle" onClick={() => setJdOpen(true)}>
          + Match against a job description (optional)
        </button>
      )}
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept={IMPORT_ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          run(file);
        }}
      />
    </div>
  );
}

import { useState } from 'react';
import { adminApi, day, num, rupees, when, type AtsStats } from './api';
import { BarChart } from './BarChart';
import { HBars, reasonLabel, SECTION_LABEL } from './Funnel';
import { ErrorBox, Stat, useLoad } from './ui';

/**
 * ATS checker: uploads on /ats-check (and the home page), the ₹299 unlock, and use of the
 * ATS report inside the editor (supabase/schema.sql → admin_ats).
 */

const share = (a: number, b: number) => (b ? a / b : 0);
const pctText = (a: number, b: number) => (b ? `${Math.round(share(a, b) * 100)}%` : '—');

export function AtsTab({ onError }: { onError: (e: Error | null) => void }) {
  const [days, setDays] = useState(30);
  const { data, error, loading, reload } = useLoad<AtsStats>(() => adminApi.ats(days), [days]);

  return (
    <section>
      <div className="adm-bar">
        <div className="seg" role="group" aria-label="Period">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>
              {d} days
            </button>
          ))}
        </div>
        <span className="spacer" />
        {data && <span className="adm-muted">Updated {when(data.generated_at)}</span>}
        <button type="button" className="btn small" onClick={reload} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <ErrorBox error={error} retry={reload} onError={onError} />
      {data && <AtsBody a={data} />}
    </section>
  );
}

function AtsBody({ a }: { a: AtsStats }) {
  const f = a.funnel;
  const period = `last ${a.days} days`;
  const steps: [string, number][] = [
    ['Opened the checker page', f.visited],
    ['Tried to upload a CV', f.tried],
    ['Upload worked', f.uploaded],
    ['Saw their score', f.viewed],
    ['Clicked Unlock', f.unlock],
    ['Saw the price', f.price],
    ['Started paying', f.pay_start],
    ['Paid', f.paid],
    ['Opened the fixed resume', f.edited],
    ['Downloaded the PDF', f.downloaded],
  ];
  const top = Math.max(1, ...steps.map(([, n]) => n));
  const first = a.daily.findIndex((d) => d.uploads + d.paid > 0);
  const daily = first < 0 ? a.daily : a.daily.slice(first);
  const e = a.editor;

  return (
    <>
      <div className="adm-stats">
        <Stat label="CVs checked" value={num(a.uploads)} sub={`${num(f.uploaded)} people · ${num(a.from_home)} from the home page`} />
        <Stat label="Average score" value={a.avg_score == null ? '—' : `${a.avg_score}/100`} sub={a.avg_issues == null ? undefined : `${a.avg_issues} fixes found on average`} />
        <Stat label="Paid to unlock" value={num(f.paid)} sub={`${pctText(f.paid, f.viewed)} of those who saw their score`} />
        <Stat label="Revenue from checker" value={rupees(a.revenue_paise)} sub={`${num(a.payments)} payments recorded`} />
        <Stat label="Uploads that failed" value={num(a.failed)} sub={`${pctText(a.failed, a.uploads + a.failed)} of upload attempts`} tone={a.failed && share(a.failed, a.uploads + a.failed) > 0.15 ? 'warn' : undefined} />
        <Stat label="Closed payment" value={num(a.dismissed)} sub={a.pay_failed ? `${num(a.pay_failed)} payment errors` : 'people who closed Razorpay'} />
      </div>

      <h2 className="adm-h">Checker funnel, {period}</h2>
      <p className="adm-muted adm-help">
        People who reached each step. The red figure is how many of the row above stopped there. Some uploads come from the box on the home page,
        so "Tried to upload" can be higher than the checker page visits.
      </p>
      <div className="adm-card">
        <ol className="adm-funnel">
          {steps.map(([label, n], i) => {
            const prev = i ? steps[i - 1][1] : 0;
            const lost = i > 1 ? prev - n : 0;
            return (
              <li key={label}>
                <span className="name">{label}</span>
                <span className="track">
                  <span className="fill" style={{ width: `${(n / top) * 100}%` }} />
                </span>
                <span className="n">
                  <b>{num(n)}</b> {i > 1 && <span className="adm-muted">{pctText(n, f.uploaded)}</span>}
                </span>
                <span className="lost">{lost > 0 ? `−${num(lost)} (${pctText(lost, prev)})` : ''}</span>
              </li>
            );
          })}
        </ol>
        {f.gate > 0 && <p className="adm-muted">{num(f.gate)} were asked to sign in before paying.</p>}
      </div>

      <h2 className="adm-h">Daily, {period}</h2>
      <div className="adm-charts">
        <BarChart title="CVs checked" total={num(a.uploads)} points={daily.map((d) => ({ label: day(d.day), value: d.uploads }))} />
        <BarChart title="Paid unlocks" total={num(a.payments)} points={daily.map((d) => ({ label: day(d.day), value: d.paid }))} />
      </div>

      <div className="adm-two">
        <div className="adm-card">
          <h3>Scores people got</h3>
          <HBars rows={a.scores.map((s) => ({ key: s.band, label: s.band, n: s.count }))} empty="No CVs checked yet." />
          <p className="adm-muted">
            {num(a.with_jd)} of {num(a.uploads)} checks included a job description.
          </p>
        </div>
        <div className="adm-card">
          <h3>Why they did not pay</h3>
          <HBars rows={a.reasons.map((r) => ({ key: r.reason, label: reasonLabel(r.reason), n: r.people }))} empty="No answers from checker users yet." wide />
        </div>
        <div className="adm-card">
          <h3>Files uploaded</h3>
          <HBars rows={a.types.map((t) => ({ key: t.key, label: t.key.toUpperCase(), n: t.count }))} empty="No uploads yet." />
          <h3 className="adm-sub">Devices</h3>
          <HBars rows={a.devices.map((d) => ({ key: d.key, label: d.key, n: d.people }))} empty="No uploads yet." />
        </div>
        <div className="adm-card">
          <h3>Why uploads failed</h3>
          <HBars rows={a.failures.map((x) => ({ key: x.reason, label: x.reason, n: x.count }))} empty="No failed uploads." wide />
        </div>
      </div>

      <h2 className="adm-h">ATS score in the editor, {period}</h2>
      <div className="adm-stats">
        <Stat label="Opened the ATS report" value={num(e.opened_report)} sub={`${pctText(e.opened_report, e.editor_people)} of editor users · ${num(e.opens)} opens`} />
        <Stat label="Score when opening the editor" value={e.avg_open_score == null ? '—' : `${e.avg_open_score}/100`} sub="average" />
        <Stat label="Score when clicking Download" value={e.avg_download_score == null ? '—' : `${e.avg_download_score}/100`} sub="average" />
        <Stat label="Added a job description" value={num(e.jd_added)} sub="people" />
        <Stat label="Clicked a fix" value={num(e.fix_clicks)} sub="jumps from the report to a section" />
      </div>
      {e.fix_sections.length > 0 && (
        <div className="adm-two">
          <div className="adm-card">
            <h3>Fixes clicked, by section</h3>
            <HBars rows={e.fix_sections.map((s) => ({ key: s.key, label: SECTION_LABEL[s.key] ?? s.key, n: s.count }))} empty="" wide />
          </div>
        </div>
      )}
    </>
  );
}

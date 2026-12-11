import { Fragment, useState } from 'react';
import { WHY_NOT } from '../components/Checkout';
import { priceLabel } from '../config';
import { adminApi, day, num, when, type Funnel, type Journey, type JourneyEvent, type JourneyFilter, type Split } from './api';
import { ErrorBox, Stat, useLoad } from './ui';
import { Reminders } from './Reminders';

/** Why a paid download fell back to the print dialog (see downloadPdf). */
const WHY: Record<string, string> = {
  server_pdf_off: 'server PDFs off (UNLOCK_SECRET not set?)',
  no_token: 'purchase has no signed token',
  network: 'PDF server unreachable',
  http_500: 'PDF server error',
  http_504: 'PDF server timed out',
  http_413: 'resume too large',
};

/**
 * Drop-off: where visitors stop on the way to paying, and why.
 * Built from the site's own events (supabase/schema.sql → events, admin_funnel, admin_journeys).
 */

export const STEPS = [
  'Visited the site',
  'Went to sign in',
  'Signed in',
  'Opened the editor',
  'Edited a resume',
  'Finished a resume',
  'Clicked Download',
  'Saw the price',
  'Started paying',
  'Paid',
];
/** Short labels for the heat map's column headings. */
const SHORT = ['Visited', 'Sign-in page', 'Signed in', 'Editor', 'Edited', 'Finished', 'Download', 'Price', 'Pay click', 'Paid'];

const EVENT_LABEL: Record<string, string> = {
  page_view: 'Viewed a page',
  signin_start: 'Started signing in',
  design_switch_back: 'Switched back to a paid design',
  signed_in: 'Signed in',
  doc_created: 'Created a resume',
  editor_open: 'Opened the editor',
  step_view: 'Opened a section',
  resume_edited: 'Edited the resume',
  resume_complete: 'Resume looks finished',
  ai_used: 'Used AI writing help',
  copy_text: 'Copied plain text',
  download_click: 'Clicked Download',
  signin_gate: 'Asked to sign in to download',
  checkout_open: 'Saw the price',
  pay_start: 'Clicked Pay',
  pay_dismiss: 'Closed Razorpay without paying',
  pay_failed: 'Payment failed',
  pay_error: 'Payment could not start',
  paid: 'Paid',
  upi_claim: 'Sent a UPI reference',
  checkout_close: 'Closed the checkout',
  exit_reason: 'Said why they did not pay',
  pdf_download: 'Downloaded the PDF',
  open_in_browser: 'Opened in Chrome / Safari',
  checkout_preview: 'Previewed before paying',
  market_chosen: 'Picked India / UAE',
  ats_check_upload: 'Checked a CV (ATS checker)',
  ats_check_view: 'Saw their ATS score',
  ats_check_unlock: 'Clicked Unlock on the ATS report',
  ats_check_failed: 'ATS check upload failed',
  ats_check_edit: 'Opened the fixed resume',
  ats_panel_open: 'Opened the ATS report in the editor',
  ats_fix_click: 'Clicked an ATS fix',
  ats_jd_added: 'Added a job description',
};
const eventLabel = (n: string) => EVENT_LABEL[n] ?? n;

const REASON_LABEL: Record<string, string> = Object.fromEntries(WHY_NOT.map((w) => [w.id, w.label(priceLabel)]));
export const reasonLabel = (r: string) => REASON_LABEL[r] ?? r;

export const SECTION_LABEL: Record<string, string> = {
  design: 'Design',
  contact: 'Contact',
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  extras: 'Projects',
  more: 'More sections',
};

const share = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const pctText = (a: number, b: number) => (b ? `${share(a, b)}%` : '—');

export function FunnelTab({ onError }: { onError: (e: Error | null) => void }) {
  const [days, setDays] = useState(30);
  const { data: f, error, loading, reload } = useLoad<Funnel>(() => adminApi.funnel(days), [days]);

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
        {f && <span className="adm-muted">Updated {when(f.generated_at)}</span>}
        <button type="button" className="btn small" onClick={reload} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <ErrorBox error={error} retry={reload} onError={onError} />
      {f && (f.events ? <FunnelBody f={f} /> : <NoEvents />)}
      {f && <Reminders days={days} onError={onError} />}
      {f && <Journeys days={days} onError={onError} />}
    </section>
  );
}

function NoEvents() {
  return (
    <div className="adm-card">
      <h3>No visits recorded yet</h3>
      <p className="adm-muted">
        Tracking starts once the latest <code>supabase/schema.sql</code> has been run in Supabase → SQL Editor and this version is live.
        Visits from super admin accounts are left out, so open the site in a private window to check that it works.
      </p>
    </div>
  );
}

function FunnelBody({ f }: { f: Funnel }) {
  const s = f.steps;
  const visitors = s[0];
  // The step that loses the largest share of the people who reached the one before it.
  let worst = -1;
  let worstLoss = 0;
  for (let i = 1; i < s.length; i++) {
    const loss = s[i - 1] ? (s[i - 1] - s[i]) / s[i - 1] : 0;
    if (s[i - 1] >= 3 && loss > worstLoss) (worst = i), (worstLoss = loss);
  }
  const c = (k: string) => f.checkout[k] ?? { events: 0, people: 0 };
  const period = `last ${f.days} days`;

  return (
    <>
      <div className="adm-stats">
        <Stat label="Visitors" value={num(visitors)} sub={period} />
        <Stat label="Opened the editor" value={num(s[3])} sub={`${pctText(s[3], visitors)} of visitors`} />
        <Stat label="Clicked Download" value={num(s[6])} sub={`${pctText(s[6], s[3])} of editor users`} />
        <Stat label="Paid" value={num(s[9])} sub={`${pctText(s[9], s[6])} of those who clicked Download`} />
        <Stat
          label="Biggest drop"
          value={worst > 0 ? `${Math.round(worstLoss * 100)}% leave` : '—'}
          sub={worst > 0 ? `${STEPS[worst - 1]} → ${STEPS[worst]}` : 'Not enough visits yet'}
          tone={worst > 0 ? 'warn' : undefined}
        />
        <Stat label="Copied text, never paid" value={num(f.copied_unpaid)} sub="used Copy plain text instead of the PDF" />
      </div>

      <h2 className="adm-h">Funnel, {period}</h2>
      <p className="adm-muted adm-help">
        Each row counts the people who got at least that far. The red figure is how many of the row above stopped there.
      </p>
      <div className="adm-card">
        <ol className="adm-funnel">
          {STEPS.map((label, i) => {
            const lost = i ? s[i - 1] - s[i] : 0;
            return (
              <li key={label} className={i === worst ? 'worst' : undefined} title={`${label}: ${num(s[i])} people, ${pctText(s[i], visitors)} of visitors`}>
                <span className="name">{label}</span>
                <span className="track">
                  <span className="fill" style={{ width: `${visitors ? (s[i] / visitors) * 100 : 0}%` }} />
                </span>
                <span className="n">
                  <b>{num(s[i])}</b> <span className="adm-muted">{pctText(s[i], visitors)}</span>
                </span>
                <span className="lost">{i > 0 && lost > 0 ? `−${num(lost)} (${pctText(lost, s[i - 1])})` : ''}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <h2 className="adm-h">Drop-off heat map by day</h2>
      <p className="adm-muted adm-help">
        People active each day and how far they got that day. Darker cells mean more of that day's visitors reached the step; a sudden pale
        column shows where people stop.
      </p>
      <HeatMap daily={f.daily} />

      <div className="adm-two">
        <div className="adm-card">
          <h3>Why they did not pay</h3>
          <p className="adm-muted">Asked once when someone closes the checkout without paying.</p>
          <HBars rows={f.reasons.map((r) => ({ key: r.reason, label: reasonLabel(r.reason), n: r.people }))} empty="No answers yet." wide />
          {f.comments.length > 0 && (
            <>
              <h3 className="adm-sub">In their words</h3>
              <ul className="adm-quotes">
                {f.comments.map((q, i) => (
                  <li key={i}>
                    <q>{q.text}</q>
                    <span className="adm-muted">
                      {reasonLabel(q.reason)} · {when(q.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="adm-card">
          <h3>Last thing non-payers did</h3>
          <p className="adm-muted">People who opened the editor but did not pay, by their last action.</p>
          <HBars rows={f.last_action.map((r) => ({ key: r.name, label: eventLabel(r.name), n: r.people }))} empty="Nobody yet." wide />
        </div>
      </div>

      <div className="adm-two">
        <div className="adm-card">
          <h3>At the checkout</h3>
          <table className="adm-table compact">
            <thead>
              <tr>
                <th />
                <th className="n">People</th>
                <th className="n">Times</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['download_click', 'Clicked Download'],
                  ['checkout_open', `Saw the ${priceLabel} price`],
                  ['pay_start', 'Clicked Pay'],
                  ['pay_dismiss', 'Closed Razorpay without paying'],
                  ['pay_failed', 'Payment failed'],
                  ['pay_error', 'Payment could not start'],
                  ['checkout_close', 'Closed the checkout'],
                  ['paid', 'Paid'],
                  ['upi_claim', 'Paid by UPI QR'],
                  ['pdf_download', 'Downloaded a PDF'],
                ] as const
              ).map(([k, label]) => (
                <tr key={k}>
                  <td>{label}</td>
                  <td className="n">{num(c(k).people)}</td>
                  <td className="n">{num(c(k).events)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {f.failures.length > 0 && (
            <>
              <h3 className="adm-sub">Payment errors</h3>
              <table className="adm-table compact">
                <tbody>
                  {f.failures.map((x) => (
                    <tr key={x.reason}>
                      <td>{x.reason}</td>
                      <td className="n">{num(x.count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="adm-card">
          <h3>Editor sections opened</h3>
          <p className="adm-muted">People who opened each section. A section few people reach can be where they give up.</p>
          <HBars rows={f.editor_steps.map((r) => ({ key: r.step, label: SECTION_LABEL[r.step] ?? r.step, n: r.people }))} empty="Nobody yet." />
        </div>
      </div>

      <div className="adm-two">
        <SplitTable title="By device" rows={f.devices} />
        <SplitTable title="By where they came from" rows={f.sources} />
      </div>
    </>
  );
}

export function HBars({ rows, empty, wide }: { rows: { key: string; label: string; n: number }[]; empty: string; wide?: boolean }) {
  if (!rows.length) return <p className="adm-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className={'adm-hbars' + (wide ? ' wide' : '')}>
      {rows.map((r) => (
        <li key={r.key} title={`${r.label}: ${num(r.n)}`}>
          <span className="name">{r.label}</span>
          <span className="track">
            <span className="fill" style={{ width: `${(r.n / max) * 100}%` }} />
          </span>
          <span className="n">{num(r.n)}</span>
        </li>
      ))}
    </ul>
  );
}

function HeatMap({ daily }: { daily: Funnel['daily'] }) {
  // Newest first, leaving out the empty days before tracking started.
  const first = daily.findIndex((d) => d.steps[0] > 0);
  const rows = (first < 0 ? [] : daily.slice(first)).reverse();
  if (!rows.length) return <p className="adm-muted">No visits in this period.</p>;
  return (
    <div className="adm-table-wrap">
      <table className="adm-table adm-heat">
        <thead>
          <tr>
            <th>Day</th>
            {SHORT.map((h, i) => (
              <th key={h} className="n" title={STEPS[i]}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const base = d.steps[0];
            return (
              <tr key={d.day}>
                <td className="nowrap">{day(d.day)}</td>
                {d.steps.map((n, i) => {
                  const a = base ? n / base : 0;
                  return (
                    <td
                      key={i}
                      className={'n' + (a > 0.55 ? ' dark' : '')}
                      style={{ background: n ? `color-mix(in srgb, var(--accent) ${Math.round(8 + a * 77)}%, var(--panel))` : undefined }}
                      title={`${day(d.day)} · ${STEPS[i]}: ${num(n)} of ${num(base)} (${pctText(n, base)})`}
                    >
                      {n ? num(n) : ''}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SplitTable({ title, rows }: { title: string; rows: Split[] }) {
  return (
    <div className="adm-card">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p className="adm-muted">No visits yet.</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table compact">
            <thead>
              <tr>
                <th />
                <th className="n">Visitors</th>
                <th className="n">Editor</th>
                <th className="n">Download</th>
                <th className="n">Paid</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{r.key}</td>
                  <td className="n">{num(r.people)}</td>
                  <td className="n">{pctText(r.editor, r.people)}</td>
                  <td className="n">{pctText(r.download, r.people)}</td>
                  <td className="n">
                    {num(r.paid)} <span className="adm-muted">({pctText(r.paid, r.people)})</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const FILTERS: { id: JourneyFilter; label: string }[] = [
  { id: 'checkout', label: 'Clicked Download, did not pay' },
  { id: 'editor', label: 'Used the editor, did not pay' },
  { id: 'paid', label: 'Paid' },
  { id: '', label: 'Everyone' },
];

function Journeys({ days, onError }: { days: number; onError: (e: Error | null) => void }) {
  const [filter, setFilter] = useState<JourneyFilter>('checkout');
  const [page, setPage] = useState(0);
  const LIMIT = 30;
  const { data, error, loading, reload } = useLoad<Journey[]>(() => adminApi.journeys(days, filter, page * LIMIT, LIMIT), [days, filter, page]);
  const rows = data ?? [];
  const total = rows[0]?.total ?? 0;

  return (
    <>
      <h2 className="adm-h">Visitor journeys</h2>
      <p className="adm-muted adm-help">What each visitor did, step by step. Resume content is never recorded.</p>
      <div className="adm-bar">
        <div className="seg" role="group" aria-label="Which visitors">
          {FILTERS.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={filter === x.id}
              onClick={() => {
                setFilter(x.id);
                setPage(0);
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <ErrorBox error={error} retry={reload} onError={onError} />
      {!loading && rows.length === 0 && !error && <p className="adm-muted">Nobody in this group yet.</p>}
      <ul className="adm-journeys">
        {rows.map((j) => (
          <li key={j.anon_id}>
            <details>
              <summary>
                <span className="who">{j.email ?? `Visitor ${j.anon_id.slice(0, 8)}`}</span>
                <span className={'adm-pill' + (j.furthest === 9 ? ' verified' : j.furthest >= 6 ? ' pending' : '')}>{STEPS[j.furthest]}</span>
                <span className="adm-muted">
                  {[j.device, j.source].filter(Boolean).join(' · ')}
                  {(j.browsers ?? 1) > 1 ? ` · ${j.browsers} browsers` : ''} · {num(j.count)} events · last seen {when(j.last_at)}
                </span>
              </summary>
              <ol className="adm-timeline">
                {j.events.map((e, i) => (
                  <Fragment key={i}>
                    <li>
                      <time>{new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time>
                      <span>{describe(e)}</span>
                    </li>
                  </Fragment>
                ))}
              </ol>
              <p className="adm-muted">
                Visitor id <code>{j.anon_id}</code>. Search for it as the custom user id in Clarity recordings, if Clarity is on.
              </p>
            </details>
          </li>
        ))}
      </ul>
      {total > LIMIT && (
        <div className="adm-pager">
          <button type="button" className="btn small" disabled={page === 0} onClick={() => setPage(page - 1)}>
            ← Newer
          </button>
          <span className="adm-muted">
            {page * LIMIT + 1}–{Math.min(total, (page + 1) * LIMIT)} of {num(total)}
          </span>
          <button type="button" className="btn small" disabled={(page + 1) * LIMIT >= total} onClick={() => setPage(page + 1)}>
            Older →
          </button>
        </div>
      )}
    </>
  );
}

/** One line of a journey, with the useful detail from the event's properties. */
function describe(e: JourneyEvent): string {
  const p = e.props ?? {};
  const bits: string[] = [];
  if (e.name === 'page_view') return `Viewed ${e.path ?? 'a page'}`;
  if (e.name === 'step_view' && p.s) return `Opened ${SECTION_LABEL[String(p.s)] ?? p.s}`;
  if (e.name === 'exit_reason') return `Said: “${reasonLabel(String(p.r ?? ''))}”${p.t ? ` — ${p.t}` : ''}`;
  if (p.via) bits.push(String(p.via));
  if (p.tpl) bits.push(`template ${p.tpl}`);
  if (typeof p.ats === 'number') bits.push(`ATS ${p.ats}%`);
  if (typeof p.pages === 'number' && p.pages > 1) bits.push(`${p.pages} pages`);
  if (p.method) bits.push(String(p.method));
  if (p.r) bits.push(String(p.r));
  if (p.how) bits.push(p.how === 'file' ? 'file' : `print dialog${p.why ? `: ${WHY[String(p.why)] ?? String(p.why)}` : ''}`);
  if (p.paid === true) bits.push('already paid');
  if (p.again === true) bits.push('another design');
  if (p.new_design === true) bits.push('new design, not paid');
  return eventLabel(e.name) + (bits.length ? ` (${bits.join(', ')})` : '');
}

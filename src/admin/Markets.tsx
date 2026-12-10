import { useState } from 'react';
import { adminApi, day, num, rupees, when, type MarketKey, type Markets, type MarketStats } from './api';
import { BarChart } from './BarChart';
import { HBars, SplitTable, STEPS } from './Funnel';
import { ErrorBox, Phones, Stat, useLoad } from './ui';

/**
 * UAE vs India: visitors, funnel, resumes and money per job market (supabase/schema.sql → admin_markets).
 * A visitor's market is the latest one their events show; resumes use the market saved on the resume.
 */

const NAME: Record<MarketKey, string> = { ae: 'UAE', in: 'India', none: 'Not chosen' };
const VIA: Record<string, string> = {
  url: 'ad link (?market=)',
  welcome: 'first-visit question',
  dismiss: 'closed the question (India)',
  pill: 'landing page switch',
};

const share = (a: number, b: number) => (b ? a / b : 0);
const pctText = (a: number, b: number) => (b ? `${Math.round(share(a, b) * 100)}%` : '—');
/** A rate as a %, with one decimal under 10% so small numbers still compare. */
const rate = (a: number, b: number) => {
  if (!b) return '—';
  const r = share(a, b) * 100;
  return `${r < 10 && r > 0 ? r.toFixed(1) : Math.round(r)}%`;
};

export function MarketsTab({ onError }: { onError: (e: Error | null) => void }) {
  const [days, setDays] = useState(30);
  const { data, error, loading, reload } = useLoad<Markets>(() => adminApi.markets(days), [days]);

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
      {data && <MarketsBody m={data} />}
    </section>
  );
}

function MarketsBody({ m }: { m: Markets }) {
  const get = (k: MarketKey): MarketStats =>
    m.markets.find((x) => x.key === k) ?? {
      key: k,
      steps: Array(10).fill(0),
      resumes: 0,
      resumes_period: 0,
      finished_period: 0,
      unlocked: 0,
      payments: 0,
      revenue_paise: 0,
      devices: [],
      sources: [],
    };
  const ae = get('ae');
  const ind = get('in');
  const none = get('none');
  const all = ae.steps[0] + ind.steps[0] + none.steps[0];
  const period = `last ${m.days} days`;
  const cols = [ae, ind, none];
  // Leave out the empty days before anyone chose a market.
  const first = m.daily.findIndex((d) => d.ae_visitors + d.in_visitors + d.ae_resumes + d.in_resumes > 0);
  const daily = first < 0 ? m.daily : m.daily.slice(first);

  return (
    <>
      <div className="adm-stats">
        <Stat label="UAE visitors" value={num(ae.steps[0])} sub={`${pctText(ae.steps[0], all)} of all visitors, ${period}`} />
        <Stat label="UAE resumes started" value={num(ae.resumes_period)} sub={`${num(ae.resumes)} saved to accounts in all`} />
        <Stat label="UAE resumes finished" value={num(ae.finished_period)} sub={`saved resumes finished, ${period}`} />
        <Stat label="UAE paid" value={num(ae.steps[9])} sub={`${rupees(ae.revenue_paise)} recorded · ${num(ae.unlocked)} UAE resumes unlocked`} />
        <Stat
          label="Visitor → paid, UAE"
          value={rate(ae.steps[9], ae.steps[0])}
          sub={`India ${rate(ind.steps[9], ind.steps[0])}`}
          tone={ae.steps[0] >= 20 && share(ae.steps[9], ae.steps[0]) < share(ind.steps[9], ind.steps[0]) / 2 ? 'warn' : undefined}
        />
        <Stat label="Editor → Download, UAE" value={rate(ae.steps[6], ae.steps[3])} sub={`India ${rate(ind.steps[6], ind.steps[3])}`} />
      </div>

      <h2 className="adm-h">Funnel side by side, {period}</h2>
      <p className="adm-muted adm-help">
        People who got at least that far, and the share of that market's visitors. Green or red marks where UAE does clearly better or worse
        than India. "Not chosen" is mostly visits from before the India / UAE question existed.
      </p>
      <div className="adm-table-wrap">
        <table className="adm-table adm-mk-table">
          <thead>
            <tr>
              <th>Step</th>
              {cols.map((c) => (
                <th key={c.key} className={'n ' + c.key}>
                  {NAME[c.key]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {STEPS.map((label, i) => {
              const a = share(ae.steps[i], ae.steps[0]);
              const b = share(ind.steps[i], ind.steps[0]);
              const cmp = i === 0 || ae.steps[0] < 10 || ind.steps[0] < 10 ? '' : a > b * 1.25 && a - b > 0.01 ? 'better' : a < b * 0.8 && b - a > 0.01 ? 'worse' : '';
              return (
                <tr key={label}>
                  <td>{label}</td>
                  {cols.map((c) => (
                    <td key={c.key} className={'n ' + c.key}>
                      <b>{num(c.steps[i])}</b>{' '}
                      {i > 0 && <span className={c.key === 'ae' && cmp ? cmp : 'adm-muted'}>{rate(c.steps[i], c.steps[0])}</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr>
              <td>Resumes started (accounts)</td>
              {cols.map((c) => (
                <td key={c.key} className={'n ' + c.key}>
                  {c.key === 'none' ? '' : num(c.resumes_period)}
                </td>
              ))}
            </tr>
            <tr>
              <td>Resumes finished (accounts)</td>
              {cols.map((c) => (
                <td key={c.key} className={'n ' + c.key}>
                  {c.key === 'none' ? '' : num(c.finished_period)}
                </td>
              ))}
            </tr>
            <tr>
              <td>Revenue recorded</td>
              {cols.map((c) => (
                <td key={c.key} className={'n ' + c.key}>
                  {c.key === 'none' ? '' : rupees(c.revenue_paise)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <h2 className="adm-h">Daily, {period}</h2>
      <div className="adm-charts">
        <BarChart title="UAE visitors" total={num(ae.steps[0])} points={daily.map((d) => ({ label: day(d.day), value: d.ae_visitors }))} />
        <BarChart title="UAE resumes started" total={num(daily.reduce((s, d) => s + d.ae_resumes, 0))} points={daily.map((d) => ({ label: day(d.day), value: d.ae_resumes }))} />
        <BarChart title="India visitors" total={num(ind.steps[0])} points={daily.map((d) => ({ label: day(d.day), value: d.in_visitors }))} />
        <BarChart title="India resumes started" total={num(daily.reduce((s, d) => s + d.in_resumes, 0))} points={daily.map((d) => ({ label: day(d.day), value: d.in_resumes }))} />
      </div>

      <div className="adm-two">
        <SplitTable title="Where UAE visitors come from" rows={ae.sources} />
        <SplitTable title="Where India visitors come from" rows={ind.sources} />
        <div className="adm-card">
          <h3>How people picked their market</h3>
          <HBars
            rows={m.chosen.map((c) => ({ key: c.market + c.via, label: `${NAME[c.market]} · ${VIA[c.via] ?? c.via}`, n: c.people }))}
            empty="No one has picked a market in this period."
            wide
          />
        </div>
        <div className="adm-card">
          <h3>Devices</h3>
          <HBars
            rows={[ae, ind].flatMap((c) => c.devices.map((d) => ({ key: c.key + d.key, label: `${NAME[c.key]} · ${d.key}`, n: d.people })))}
            empty="No visits yet."
            wide
          />
        </div>
      </div>

      <h2 className="adm-h">Latest UAE resumes</h2>
      <p className="adm-muted adm-help">Resumes saved to accounts with the UAE market, most recently edited first. Guests who never signed in are not listed.</p>
      {m.recent_ae.length === 0 ? (
        <p className="adm-note">No UAE resumes saved to accounts yet.</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table adm-cards">
            <thead>
              <tr>
                <th>Resume</th>
                <th>Account</th>
                <th>Phone</th>
                <th>Nationality · visa</th>
                <th>Last edited</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {m.recent_ae.map((r) => (
                <tr key={r.id}>
                  <td data-label="Resume">
                    <div>{r.title}</div>
                    {r.name && <div className="adm-muted">{r.name}</div>}
                  </td>
                  <td data-label="Account">{r.email ?? '—'}</td>
                  <td data-label="Phone">
                    <Phones phones={r.phones} />
                  </td>
                  <td data-label="Nationality · visa">{[r.nationality, r.visa].filter(Boolean).join(' · ') || <span className="adm-muted">—</span>}</td>
                  <td className="nowrap" data-label="Last edited">
                    {when(r.updated_at)}
                    <div className="adm-muted">started {when(r.created_at)}</div>
                  </td>
                  <td data-label="Status">
                    {r.paid ? (
                      <span className="adm-pill verified">Paid</span>
                    ) : r.finished ? (
                      <span className="adm-pill pending">Finished, not paid</span>
                    ) : (
                      <span className="adm-pill">In progress</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

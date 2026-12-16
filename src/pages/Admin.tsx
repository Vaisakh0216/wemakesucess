import { Brand } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import { useEffect, useState } from 'react';
import { adminApi, day, syncRazorpay, type SyncResult, NotAdminError, num, rupees, toCsv, when, type AdminDocument, type AdminPayment, type AdminUser, type Overview, type PaymentStatus } from '../admin/api';
import { BarChart } from '../admin/BarChart';
import { FunnelTab } from '../admin/Funnel';
import { MarketsTab } from '../admin/Markets';
import { AtsTab } from '../admin/Ats';
import { ReviewsTab } from '../admin/Reviews';
import { ErrorBox, Phones, Stat, useLoad } from '../admin/ui';
import '../admin/admin.css';
import { AccountButton } from '../components/Account';
import { setAfterSignIn, useAuth } from '../cloud';
import { Link, navigate } from '../router';
import { TEMPLATES } from '../shared/resume';

type Tab = 'overview' | 'dropoff' | 'ats' | 'uae' | 'payments' | 'users' | 'documents' | 'reviews';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'dropoff', label: 'Drop-off' },
  { id: 'ats', label: 'ATS checker' },
  { id: 'uae', label: 'UAE vs India' },
  { id: 'payments', label: 'Payments' },
  { id: 'users', label: 'Users' },
  { id: 'documents', label: 'Documents' },
  { id: 'reviews', label: 'Reviews' },
];

export function AdminPage() {
  const auth = useAuth();
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(location.search).get('tab');
    return TABS.some((x) => x.id === t) ? (t as Tab) : 'overview';
  });
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    document.title = 'Admin · aiBuildCV';
  }, []);

  const pick = (t: Tab) => {
    setTab(t);
    history.replaceState(null, '', t === 'overview' ? '/admin' : `/admin?tab=${t}`);
  };

  let body;
  if (auth.status === 'loading') body = <p className="adm-note">Checking your sign-in…</p>;
  else if (auth.status === 'off') body = <p className="adm-note">Sign-in is not switched on for this site, so there is no admin area yet.</p>;
  else if (auth.status === 'out')
    body = (
      <div className="adm-empty">
        <h2>Sign in to continue</h2>
        <p>The admin area is only for super admin accounts.</p>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            setAfterSignIn('/admin');
            navigate('/login');
          }}
        >
          Sign in
        </button>
      </div>
    );
  else if (denied)
    body = (
      <div className="adm-empty">
        <h2>Not a super admin</h2>
        <p>
          You are signed in as <b>{auth.user?.email}</b>, which is not a super admin account. To make it one, run this once in Supabase → SQL
          Editor:
        </p>
        <pre>{`insert into public.admins (user_id)\nselect id from auth.users where email = '${auth.user?.email ?? 'you@example.com'}'\non conflict do nothing;`}</pre>
        <Link href="/app" className="btn">
          Go to My Documents
        </Link>
      </div>
    );
  else {
    const onError = (e: Error | null) => {
      if (e instanceof NotAdminError) setDenied(true);
    };
    body = (
      <>
        <nav className="adm-tabs" aria-label="Admin sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => pick(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        {tab === 'overview' && <OverviewTab onError={onError} onOpen={pick} />}
        {tab === 'dropoff' && <FunnelTab onError={onError} />}
        {tab === 'ats' && <AtsTab onError={onError} />}
        {tab === 'uae' && <MarketsTab onError={onError} />}
        {tab === 'payments' && <PaymentsTab onError={onError} />}
        {tab === 'users' && <UsersTab onError={onError} />}
        {tab === 'documents' && <DocumentsTab onError={onError} />}
        {tab === 'reviews' && <ReviewsTab onError={onError} />}
      </>
    );
  }

  return (
    <div className="adm">
      <header className="dash-top">
        <Brand />
        <h1>Admin</h1>
        <span className="spacer" />
        <Link href="/app" className="btn">
          My Documents
        </Link>
        <ThemeToggle />
        <AccountButton />
      </header>
      <main className="adm-main">{body}</main>
    </div>
  );
}

const templateName = (id: string) => TEMPLATES.find((t) => t.id === id)?.name ?? (id || '—');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

function OverviewTab({ onError, onOpen }: { onError: (e: Error | null) => void; onOpen: (t: Tab) => void }) {
  const [days, setDays] = useState(30);
  const { data: o, error, loading, reload } = useLoad<Overview>(() => adminApi.overview(days), [days]);

  return (
    <section>
      <div className="adm-bar">
        <div className="seg" role="group" aria-label="Period">
          {[7, 30, 90, 365].map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>
              {d === 365 ? '1 year' : `${d} days`}
            </button>
          ))}
        </div>
        <span className="spacer" />
        {o && <span className="adm-muted">Updated {when(o.generated_at)}</span>}
        <button type="button" className="btn small" onClick={reload} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <ErrorBox error={error} retry={reload} onError={onError} />
      {o && <OverviewBody o={o} onOpen={onOpen} />}
    </section>
  );
}

function OverviewBody({ o, onOpen }: { o: Overview; onOpen: (t: Tab) => void }) {
  const period = o.days === 365 ? 'last year' : `last ${o.days} days`;
  const series = (k: 'signups' | 'documents' | 'revenue_paise' | 'ai') => o.daily.map((d) => ({ label: day(d.day), value: d[k] }));
  const sum = (k: 'signups' | 'documents' | 'revenue_paise' | 'ai' | 'payments') => o.daily.reduce((a, d) => a + d[k], 0);
  const maxT = Math.max(1, ...o.templates.map((t) => t.count));

  return (
    <>
      {o.payments.pending_count > 0 && (
        <button type="button" className="adm-alert" onClick={() => onOpen('payments')}>
          <b>{num(o.payments.pending_count)} UPI payment{o.payments.pending_count === 1 ? '' : 's'} to check</b>
          <span>{rupees(o.payments.pending_paise)} waiting to be matched against your bank statement. Open Payments →</span>
        </button>
      )}

      <h2 className="adm-h">Money</h2>
      <div className="adm-stats">
        <Stat label="Revenue, verified" value={rupees(o.payments.verified_paise)} sub="all time" />
        <Stat label="Waiting to check" value={rupees(o.payments.pending_paise)} sub={`${num(o.payments.pending_count)} UPI claims`} tone={o.payments.pending_count ? 'warn' : undefined} />
        <Stat label={`Sales, ${period}`} value={rupees(o.payments.period_paise)} sub="verified + waiting" />
        <Stat label="Purchases" value={num(o.payments.count)} sub={`${num(o.payments.resumes)} resumes · ${num(o.payments.covers)} cover letters`} />
        <Stat label="Paying users" value={num(o.users.paying)} sub={`${pct(o.users.paying, o.users.total)} of all users`} />
        <Stat label="Rejected claims" value={num(o.payments.rejected_count)} />
      </div>

      <h2 className="adm-h">Users and documents</h2>
      <div className="adm-stats">
        <Stat label="Users" value={num(o.users.total)} sub={`+${num(o.users.new_period)} in the ${period}, +${num(o.users.new_today)} today`} />
        <Stat label="Signed in, 7 days" value={num(o.users.active_7d)} sub={`${num(o.users.active_30d)} in 30 days`} />
        <Stat label="Resumes" value={num(o.documents.resumes)} sub={`${num(o.documents.edited_7d)} documents edited in 7 days`} />
        <Stat label="Cover letters" value={num(o.documents.covers)} />
        <Stat label="Unlocked documents" value={num(o.documents.unlocked)} sub={`${pct(o.documents.unlocked, o.documents.resumes + o.documents.covers)} of documents`} />
        <Stat label="AI generations" value={num(o.ai.period)} sub={`${num(o.ai.today)} today · ${num(o.ai.users_period)} users`} />
      </div>

      <h2 className="adm-h">Daily, {period}</h2>
      <div className="adm-charts">
        <BarChart title="Revenue" total={rupees(sum('revenue_paise'))} points={series('revenue_paise')} format={rupees} />
        <BarChart title="New users" total={num(sum('signups'))} points={series('signups')} />
        <BarChart title="New documents" total={num(sum('documents'))} points={series('documents')} />
        <BarChart title="AI generations" total={num(sum('ai'))} points={series('ai')} />
      </div>
      <details className="adm-details">
        <summary>Show daily numbers as a table</summary>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Day</th>
                <th className="n">New users</th>
                <th className="n">New documents</th>
                <th className="n">Purchases</th>
                <th className="n">Revenue</th>
                <th className="n">AI</th>
              </tr>
            </thead>
            <tbody>
              {[...o.daily].reverse().map((d) => (
                <tr key={d.day}>
                  <td>{day(d.day)}</td>
                  <td className="n">{num(d.signups)}</td>
                  <td className="n">{num(d.documents)}</td>
                  <td className="n">{num(d.payments)}</td>
                  <td className="n">{rupees(d.revenue_paise)}</td>
                  <td className="n">{num(d.ai)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="adm-two">
        <div className="adm-card">
          <h3>Templates in use</h3>
          {o.templates.length === 0 && <p className="adm-muted">No resumes saved to accounts yet.</p>}
          <ul className="adm-hbars">
            {o.templates.map((t) => (
              <li key={t.template}>
                <span className="name">{templateName(t.template)}</span>
                <span className="track">
                  <span className="fill" style={{ width: `${(t.count / maxT) * 100}%` }} />
                </span>
                <span className="n">{num(t.count)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="adm-card">
          <h3>Most AI use, {period}</h3>
          {o.top_ai_users.length === 0 && <p className="adm-muted">No AI generations in this period.</p>}
          <table className="adm-table compact">
            <tbody>
              {o.top_ai_users.map((u) => (
                <tr key={u.email}>
                  <td>{u.email}</td>
                  <td className="n">{num(u.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="adm-muted">{num(o.ai.all_time)} generations all time. The daily limit per user is set by AI_DAILY_LIMIT.</p>
        </div>
      </div>
      <p className="adm-muted adm-foot">
        Counts cover signed-in accounts. Documents made without signing in stay in that browser and are not counted.
      </p>
    </>
  );
}

const STATUS_LABEL: Record<PaymentStatus, string> = { pending: 'To check', verified: 'Verified', rejected: 'Rejected' };

const AUTO_PROBLEM: Record<string, string> = {
  service_key_missing:
    'SUPABASE_SERVICE_ROLE_KEY is not set in Vercel, so the server cannot save Razorpay payments here. Add it (Supabase → Project Settings → API keys → service_role / secret key), then redeploy.',
  service_key_rejected:
    'Supabase rejected SUPABASE_SERVICE_ROLE_KEY. It may be the anon key, from another project, or revoked. Copy the service_role (secret) key again into Vercel, then redeploy.',
  function_missing: 'The payments functions are missing in Supabase. Run supabase/schema.sql again in Supabase → SQL Editor.',
  error: 'Saving Razorpay payments failed.',
};
const DOC_LABEL: Record<SyncResult['orders'][number]['doc'], string> = {
  unlocked: 'Buyer has it unlocked',
  fixed: 'Unlocked for the buyer now',
  missing: 'Document not in their account',
  not_signed_in: 'No account on the order',
};

function SyncReport({ r, onClose }: { r: SyncResult; onClose: () => void }) {
  const added = r.orders.filter((o) => o.added).length;
  const failed = r.orders.filter((o) => o.error);
  return (
    <div className="adm-sync" role="status">
      <div className="adm-sync-head">
        <b>
          {r.paid} paid Razorpay order{r.paid === 1 ? '' : 's'} found
          {added ? `, ${added} added here` : ', all already here'}
          {failed.length ? `, ${failed.length} could not be saved` : ''}.
        </b>
        <button type="button" className="btn small" onClick={onClose}>
          Close
        </button>
      </div>
      {r.auto.ok ? (
        <p>Automatic recording works: new Razorpay payments will appear here on their own.{r.auto.webhook ? '' : ' Tip: also add the Razorpay webhook (see README) so payments from closed tabs are saved too.'}</p>
      ) : (
        <p className="adm-sync-warn">
          New payments will not appear on their own yet. {AUTO_PROBLEM[r.auto.problem ?? 'error'] ?? AUTO_PROBLEM.error}
          {r.auto.detail ? ` (${r.auto.detail})` : ''}
          {r.auto.webhook ? '' : ' The Razorpay webhook secret (RAZORPAY_WEBHOOK_SECRET) is not set either.'} Until then, press Sync from Razorpay to catch up.
        </p>
      )}
      {r.orders.length > 0 && (
        <ul>
          {r.orders.map((o) => (
            <li key={o.order}>
              {when(o.at)} · ₹{o.rupees} {o.product === 'cover' ? 'cover letter' : 'resume'} · <code>{o.order}</code> ·{' '}
              {o.error ? `not saved: ${o.error === 'schema_not_updated' ? 'run supabase/schema.sql again' : o.error}` : `${o.added ? 'added' : 'already here'}, ${DOC_LABEL[o.doc].toLowerCase()}`}
            </li>
          ))}
        </ul>
      )}
      {r.skipped > 0 && <p className="adm-muted">{r.skipped} paid order{r.skipped === 1 ? ' was' : 's were'} not from this site (no document attached) and were skipped.</p>}
    </div>
  );
}

function PaymentsTab({ onError }: { onError: (e: Error | null) => void }) {
  const [status, setStatus] = useState<PaymentStatus | ''>('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const LIMIT = 100;
  const { data, error, loading, reload } = useLoad<AdminPayment[]>(() => adminApi.payments(status, page * LIMIT, LIMIT), [status, page]);
  const rows = data ?? [];
  const total = rows[0]?.total ?? 0;

  const set = async (p: AdminPayment, s: PaymentStatus) => {
    setBusy(p.id);
    setActionErr(null);
    try {
      await adminApi.setPaymentStatus(p.id, s);
      reload();
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : 'Could not update the payment.');
    } finally {
      setBusy(null);
    }
  };

  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState<SyncResult | null>(null);
  const sync = async () => {
    setSyncing(true);
    setActionErr(null);
    try {
      setSynced(await syncRazorpay());
      reload();
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : 'Could not sync from Razorpay.');
    } finally {
      setSyncing(false);
    }
  };

  const exportCsv = () => {
    const csv = toCsv(
      rows.map((p) => ({
        date: p.created_at,
        status: p.status,
        method: p.method,
        reference: p.reference,
        product: p.product,
        rupees: p.amount_paise / 100,
        account: p.email ?? '',
        payer_name: p.payer_name ?? '',
        payer_email: p.payer_email ?? '',
        document: p.doc_title ?? '',
        document_id: p.doc_id,
        reviewed_at: p.reviewed_at ?? '',
      })),
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `payments-${status || 'all'}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <section>
      <div className="adm-bar">
        <div className="seg" role="group" aria-label="Payment status">
          {(['pending', 'verified', 'rejected', ''] as const).map((s) => (
            <button
              key={s || 'all'}
              type="button"
              aria-pressed={status === s}
              onClick={() => {
                setStatus(s);
                setPage(0);
              }}
            >
              {s ? STATUS_LABEL[s] : 'All'}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button type="button" className="btn small" onClick={sync} disabled={syncing}>
          {syncing ? 'Syncing…' : 'Sync from Razorpay'}
        </button>
        <button type="button" className="btn small" onClick={exportCsv} disabled={!rows.length}>
          Export CSV
        </button>
        <button type="button" className="btn small" onClick={reload} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <p className="adm-muted adm-help">
        Razorpay payments are checked by the server and arrive here as Verified on their own. Older UPI QR claims went to your personal UPI ID, so
        match each 12-digit reference against your bank or UPI app statement, then mark it Verified or Rejected. Rejected is for your records.
      </p>
      {synced && <SyncReport r={synced} onClose={() => setSynced(null)} />}
      <ErrorBox error={error} retry={reload} onError={onError} />
      {actionErr && (
        <div className="adm-error" role="alert">
          {actionErr}
        </div>
      )}
      {!loading && !error && rows.length === 0 && <p className="adm-note">No {status ? STATUS_LABEL[status].toLowerCase() + ' ' : ''}payments.</p>}
      {rows.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table adm-cards">
            <thead>
              <tr>
                <th>Date</th>
                <th>Account</th>
                <th>For</th>
                <th className="n">Amount</th>
                <th>Reference</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="nowrap" data-label="Date">{when(p.created_at)}</td>
                  <td data-label="Account">
                    <div>{p.email ?? '—'}</div>
                    {(p.payer_name || (p.payer_email && p.payer_email !== p.email)) && (
                      <div className="adm-muted">{[p.payer_name, p.payer_email !== p.email ? p.payer_email : ''].filter(Boolean).join(' · ')}</div>
                    )}
                  </td>
                  <td data-label="For">
                    <div>{p.product === 'cover' ? 'Cover letter' : 'Resume'}</div>
                    {p.doc_title && <div className="adm-muted">{p.doc_title}</div>}
                  </td>
                  <td className="n" data-label="Amount">{rupees(p.amount_paise)}</td>
                  <td data-label="Reference">
                    <code>{p.reference}</code>
                    <div className="adm-muted">{p.method === 'upi' ? 'UPI' : 'Razorpay'}</div>
                    {p.uses > 1 && <div className="adm-flag">⚠ Used {p.uses} times</div>}
                  </td>
                  <td data-label="Status">
                    <span className={'adm-pill ' + p.status}>{STATUS_LABEL[p.status]}</span>
                    {p.reviewed_at && <div className="adm-muted">{when(p.reviewed_at)}</div>}
                  </td>
                  <td className="actions">
                    {p.status !== 'verified' && (
                      <button type="button" className="btn small" disabled={busy === p.id} onClick={() => set(p, 'verified')}>
                        Verify
                      </button>
                    )}
                    {p.status !== 'rejected' && (
                      <button type="button" className="btn small ghost" disabled={busy === p.id} onClick={() => set(p, 'rejected')}>
                        Reject
                      </button>
                    )}
                    {p.status !== 'pending' && p.method === 'upi' && (
                      <button type="button" className="btn small ghost" disabled={busy === p.id} onClick={() => set(p, 'pending')}>
                        Undo
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} limit={LIMIT} total={total} onPage={setPage} />
    </section>
  );
}

function UsersTab({ onError }: { onError: (e: Error | null) => void }) {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const LIMIT = 50;
  const { data, error, loading, reload } = useLoad<AdminUser[]>(() => adminApi.users(search, page * LIMIT, LIMIT), [search, page]);
  const rows = data ?? [];

  const exportCsv = () => {
    const csv = toCsv(
      rows.map((u) => ({
        email: u.email,
        name: u.name,
        phone: u.phones?.[0] ?? '',
        other_phones: (u.phones ?? []).slice(1).join(' / '),
        joined: u.created_at,
        last_sign_in: u.last_sign_in_at ?? '',
        resumes: u.resumes,
        paid_rupees: u.paid_paise / 100,
      })),
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `users-${search ? 'search-' : ''}page${page + 1}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <section>
      <div className="adm-bar">
        <input className="adm-search" type="search" placeholder="Search by email, name or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        <span className="spacer" />
        {rows[0] && <span className="adm-muted">{num(rows[0].total)} users</span>}
        <button type="button" className="btn small" onClick={exportCsv} disabled={!rows.length}>
          Export CSV
        </button>
        <button type="button" className="btn small" onClick={reload} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <ErrorBox error={error} retry={reload} onError={onError} />
      {rows.length > 0 && rows[0].phones === undefined && (
        <div className="adm-error" role="alert">
          <span>
            Phone numbers need a database update. Open Supabase → SQL Editor, paste all of <code>supabase/schema.sql</code> from GitHub and press Run,
            then refresh this page. It reads the phones from every resume already saved, old and new.
          </span>
        </div>
      )}
      {!loading && !error && rows.length === 0 && <p className="adm-note">No users{search ? ' match that search' : ' yet'}.</p>}
      {rows.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table adm-cards">
            <thead>
              <tr>
                <th>User</th>
                <th>Phone</th>
                <th>Joined</th>
                <th>Last sign-in</th>
                <th className="n">Resumes</th>
                <th className="n">Cover letters</th>
                <th className="n">Paid</th>
                <th className="n">AI, 30 days</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td data-label="User">
                    <div>
                      {u.email}
                      {u.is_admin && <span className="adm-pill admin">Admin</span>}
                    </div>
                    <div className="adm-muted">{[u.name, u.provider === 'google' ? 'Google' : u.provider === 'email' ? 'Email link' : u.provider].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td data-label="Phone">
                    <Phones phones={u.phones} />
                  </td>
                  <td className="nowrap" data-label="Joined">{when(u.created_at)}</td>
                  <td className="nowrap" data-label="Last sign-in">{when(u.last_sign_in_at)}</td>
                  <td className="n" data-label="Resumes">{num(u.resumes)}</td>
                  <td className="n" data-label="Cover letters">{num(u.covers)}</td>
                  <td className="n" data-label="Paid">
                    {u.paid_paise ? rupees(u.paid_paise) : '—'}
                    {u.payments > 0 && <div className="adm-muted">{num(u.payments)} purchase{u.payments === 1 ? '' : 's'}</div>}
                  </td>
                  <td className="n" data-label="AI, 30 days">
                    {num(u.ai_30d)}
                    <div className="adm-muted">{num(u.ai_total)} total</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} limit={LIMIT} total={rows[0]?.total ?? 0} onPage={setPage} />
    </section>
  );
}

function DocumentsTab({ onError }: { onError: (e: Error | null) => void }) {
  const [page, setPage] = useState(0);
  const LIMIT = 50;
  const { data, error, loading, reload } = useLoad<AdminDocument[]>(() => adminApi.documents(page * LIMIT, LIMIT), [page]);
  const rows = data ?? [];

  return (
    <section>
      <div className="adm-bar">
        <span className="adm-muted">Recently edited, across all accounts. Only titles and settings are shown, not what people wrote.</span>
        <span className="spacer" />
        <button type="button" className="btn small" onClick={reload} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <ErrorBox error={error} retry={reload} onError={onError} />
      {!loading && !error && rows.length === 0 && <p className="adm-note">No documents saved to accounts yet.</p>}
      {rows.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table adm-cards">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Template</th>
                <th>Account</th>
                <th>Created</th>
                <th>Last edited</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id + (d.email ?? '')}>
                  <td data-label="Title">{d.title}</td>
                  <td data-label="Type">{d.kind === 'cover' ? 'Cover letter' : 'Resume'}</td>
                  <td data-label="Template">{templateName(d.template)}</td>
                  <td data-label="Account">{d.email ?? '—'}</td>
                  <td className="nowrap" data-label="Created">{when(d.created_at)}</td>
                  <td className="nowrap" data-label="Last edited">{when(d.updated_at)}</td>
                  <td data-label="Status">
                    {d.deleted_at ? (
                      <span className="adm-pill rejected">Deleted</span>
                    ) : d.paid ? (
                      <span className="adm-pill verified">Unlocked</span>
                    ) : (
                      <span className="adm-pill">Free</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} limit={LIMIT} total={rows[0]?.total ?? 0} onPage={setPage} />
    </section>
  );
}

function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  if (total <= limit) return null;
  const pages = Math.ceil(total / limit);
  return (
    <div className="adm-pager">
      <button type="button" className="btn small" disabled={page === 0} onClick={() => onPage(page - 1)}>
        ← Newer
      </button>
      <span className="adm-muted">
        Page {page + 1} of {pages}
      </span>
      <button type="button" className="btn small" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>
        Older →
      </button>
    </div>
  );
}

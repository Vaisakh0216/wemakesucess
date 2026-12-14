import { useEffect, useRef, useState } from 'react';
import { track } from '../analytics';
import { AtsUpload } from '../components/AtsUpload';
import { CategoryBars, FixList, KeywordChips, ScoreDial } from '../components/AtsReportView';
import { Checkout } from '../components/Checkout';
import { SignInGate } from '../components/SignInGate';
import { SiteFooter, SiteHeader } from '../components/Site';
import { checkToResume, getCheck, type CheckRecord } from '../checks';
import { accessToken, useAuth } from '../cloud';
import { priceLabel } from '../config';
import { adminUnlock, claimUpi, fetchConfig, isPaid, loadUnlock, payWithRazorpay, restorePurchase, saveUnlock, type ServerConfig, type Unlock } from '../payments';
import { navigate } from '../router';
import { scoreBand } from '../shared/ats';

const STEPS = ['Reading your file', 'Finding your sections', 'Checking contact details', 'Scoring achievements and wording', 'Comparing with ATS rules'];
const STEP_MS = 750;

/** /ats-check: upload a CV. /ats-check/:id: processing, then the report (locked until paid). */
export function AtsCheckPage({ checkId }: { checkId: string | null }) {
  useEffect(() => {
    document.title = 'Free ATS resume checker: upload your CV | aiBuildCV';
  }, []);
  if (!checkId) return <UploadPage />;
  const check = getCheck(checkId);
  if (!check) return <UploadPage missing />;
  return <Report check={check} />;
}

function UploadPage({ missing = false }: { missing?: boolean }) {
  return (
    <div className="site">
      <SiteHeader />
      <section className="band check-hero">
        <p className="eyebrow">ATS resume checker</p>
        <h1>Will your resume get past the ATS?</h1>
        <p className="lead">
          Upload your CV and we check it the way applicant tracking systems read it: format, headings, contact details,
          achievements, wording and keywords.
        </p>
        {missing && <p className="err">That check is not saved in this browser. Upload your resume again.</p>}
        <AtsUpload />
        <ul className="check-points">
          <li>20 checks recruiters’ software trips on</li>
          <li>Fixes ranked by how many points they add</li>
          <li>Your file stays on your phone</li>
        </ul>
      </section>
      <SiteFooter />
    </div>
  );
}

function Report({ check }: { check: CheckRecord }) {
  const report = check.report;
  const rid = check.id;
  const auth = useAuth();
  const [cfg, setCfg] = useState<ServerConfig | null>(null);
  const [unlock, setUnlock] = useState<Unlock | null>(() => loadUnlock(rid));
  const paid = isPaid(unlock, cfg);
  const [step, setStep] = useState(() => (new URLSearchParams(location.search).has('new') ? 0 : STEPS.length));
  const processing = step < STEPS.length;
  const [gateOpen, setGateOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [wantsBuy, setWantsBuy] = useState(() => new URLSearchParams(location.search).get('buy') === '1');
  const seen = useRef(false);

  useEffect(() => {
    fetchConfig().then(setCfg);
    if (location.search) history.replaceState(null, '', location.pathname);
  }, []);

  // The "processing" steps: the score is ready already, but a short walk-through shows what was checked.
  useEffect(() => {
    if (!processing) return;
    const t = setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [step, processing]);

  useEffect(() => {
    if (processing || !cfg || seen.current) return;
    seen.current = true;
    track('ats_check_view', { paid: !!paid, issues: report.fixes.length }, rid);
  }, [processing, cfg, paid, report.fixes.length, rid]);

  // Super admins see every report free.
  useEffect(() => {
    if (paid?.token || auth.status !== 'in') return;
    let live = true;
    accessToken()
      .then((t) => adminUnlock(rid, 'resume', t))
      .then((u) => live && u && setUnlock(u));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status, !!paid?.token, rid]);

  // Back from signing in: open the checkout.
  useEffect(() => {
    if (!wantsBuy || !cfg || auth.status === 'loading' || processing) return;
    setWantsBuy(false);
    if (paid) return;
    if (auth.status === 'in' || auth.status === 'off') setCheckoutOpen(true);
    else {
      // Carried here from Instagram or Facebook to sign in and pay: ask for the sign-in straight away.
      track('signin_gate', { via: 'ats_check', from: 'carry' }, rid);
      setGateOpen(true);
    }
  }, [wantsBuy, cfg, auth.status, paid, processing]);

  const onUnlock = (via: string) => {
    if (auth.status === 'loading' || !cfg) return;
    track('ats_check_unlock', { via, signed_in: auth.status !== 'out' }, rid);
    if (auth.status === 'out') {
      track('signin_gate', { via: 'ats_check' }, rid);
      return setGateOpen(true);
    }
    setCheckoutOpen(true);
  };

  // The price was shown, however the checkout opened (a click here, or coming back from signing in).
  useEffect(() => {
    if (checkoutOpen && cfg && !paid) track('checkout_open', { method: cfg.payments ? 'razorpay' : cfg.upi ? 'upi' : 'demo', via: 'ats_check' }, rid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutOpen, !!cfg]);

  const done = (u: Unlock, method: string) => {
    setUnlock(u);
    setCheckoutOpen(false);
    checkToResume(check);
    track('paid', { method, product: 'resume', via: 'ats_check', ...(cfg?.amount ? { amount: cfg.amount } : {}) }, rid);
  };

  const pay = async () => {
    if (!cfg) return;
    const method = cfg.payments ? 'razorpay' : 'demo';
    track('pay_start', { method, via: 'ats_check' }, rid);
    try {
      if (!cfg.payments) {
        await new Promise((r) => setTimeout(r, 700));
        const u: Unlock = { rid, orderId: 'order_DEMO' + Math.random().toString(36).slice(2, 10).toUpperCase(), demo: true, tpl: check.data.template };
        saveUnlock(u);
        return done(u, 'demo');
      }
      const c = check.data.contact;
      const u = await payWithRazorpay(rid, { name: c.name, email: c.email, contact: c.phone.replace(/[^\d+]/g, '') }, 'resume', await accessToken(), check.data.template);
      if (u) done(u, 'razorpay');
      else track('pay_dismiss', { method, via: 'ats_check' }, rid);
    } catch (e) {
      const r = e instanceof Error ? e.message : String(e);
      track(/^(Could not (start|load)|Please sign in)/.test(r) ? 'pay_error' : 'pay_failed', { method, r: r.slice(0, 140) }, rid);
      throw e;
    }
  };

  const openResume = () => {
    track('ats_check_edit', {}, rid);
    const doc = checkToResume(check);
    navigate(`/edit/${doc.id}?ats=1`);
  };

  const name = check.data.contact.name.trim().split(/\s+/)[0] ?? '';
  const issues = report.fixes.length;

  if (processing)
    return (
      <div className="site">
        <SiteHeader />
        <section className="band check-processing" aria-live="polite">
          <div className="scan" aria-hidden="true">
            <div className="scan-page">
              {Array.from({ length: 9 }, (_, i) => (
                <i key={i} style={{ width: `${55 + ((i * 37) % 40)}%` }} />
              ))}
              <span className="scan-line" />
            </div>
          </div>
          <h1>Checking your resume…</h1>
          <p className="muted">{check.fileName}</p>
          <ol className="proc-steps">
            {STEPS.map((s, i) => (
              <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}>
                <span className="mark" aria-hidden="true">
                  {i < step ? '✓' : i === step ? <span className="spinner" /> : ''}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </section>
      </div>
    );

  return (
    <div className="site">
      <SiteHeader />
      <section className={'band check-report' + (paid ? '' : ' is-locked')}>
        <p className="eyebrow">ATS report · {check.fileName}</p>
        <div className="report-top">
          <ScoreDial score={report.score} hidden={!paid} />
          <div>
            {paid ? (
              <>
                <h1>
                  {name ? `${name}, your` : 'Your'} ATS score is {report.score}
                </h1>
                <p className={'band-label ' + (report.score >= 80 ? 'good' : report.score >= 60 ? 'warn' : 'bad')}>{scoreBand(report.score)}</p>
                <p className="muted">
                  {issues
                    ? `Fix the ${issues} ${issues === 1 ? 'item' : 'items'} below to raise it. Your CV is already rebuilt in an ATS-safe template, ready to edit and download.`
                    : 'Your CV passes every check. Rebuild it in an ATS-safe template any time.'}
                </p>
              </>
            ) : (
              <>
                <h1>Your ATS report is ready</h1>
                <p className="found">
                  We found <b>{issues}</b> {issues === 1 ? 'issue' : 'issues'} that can get your resume filtered out
                </p>
                <p className="muted">Unlock your score, every fix ranked by impact, and your CV rebuilt in an ATS-safe template.</p>
              </>
            )}
          </div>
        </div>

        {!paid && (
          <div className="unlock-card">
            <button className="btn primary big wide" type="button" onClick={() => onUnlock('top')}>
              Unlock my score & fixes · {priceLabel}
            </button>
            <p className="fine">One payment. Includes unlimited PDF downloads of your rebuilt resume. UPI, cards, netbanking.</p>
          </div>
        )}

        <div className="report-grid">
          <div className="report-card">
            <h4>Score by category</h4>
            <CategoryBars report={report} locked={!paid} />
          </div>
          <div className="report-card">
            <FixList report={report} locked={!paid} showPassed={!!paid} />
            {!paid && issues > 0 && (
              <button className="btn wide unlock-inline" type="button" onClick={() => onUnlock('list')}>
                🔒 See all {issues} fixes
              </button>
            )}
          </div>
          {paid && report.keywords && (
            <div className="report-card">
              <KeywordChips report={report} />
            </div>
          )}
        </div>

        {paid && (
          <div className="fix-cta">
            <button className="btn primary big wide" type="button" onClick={openResume}>
              Fix it in the ATS resume builder →
            </button>
            <p className="fine">Your rebuilt resume shows a live score as you edit. Download the PDF as often as you like.</p>
          </div>
        )}
      </section>

      {!paid && (
        <div className="sticky-unlock">
          <span>
            <b>{issues} issues found</b>
            <small>Score locked</small>
          </span>
          <button className="btn primary" type="button" onClick={() => onUnlock('sticky')}>
            Unlock · {priceLabel}
          </button>
        </div>
      )}

      <SiteFooter />

      {gateOpen && <SignInGate thing="score" doc={{ title: check.title, data: check.data }} docId={rid} check={check} onClose={() => setGateOpen(false)} />}
      {checkoutOpen && cfg && !paid && (
        <Checkout
          live={cfg.payments}
          testKeys={cfg.testMode}
          unlock={null}
          onClose={() => setCheckoutOpen(false)}
          onPay={pay}
          onRestore={async (orderId) => done(await restorePurchase(rid, orderId), 'restore')}
          upi={cfg.payments ? null : cfg.upi}
          docId={rid}
          onUpiClaim={async (utr) => {
            const u = await claimUpi(rid, utr, 'resume', { name: check.data.contact.name, email: check.data.contact.email }, await accessToken(), check.data.template);
            track('upi_claim', { product: 'resume', via: 'ats_check' }, rid);
            done(u, 'upi');
          }}
          onDownload={openResume}
          who={check.data.contact.name}
          scoreCheck={{ issues }}
        />
      )}
    </div>
  );
}

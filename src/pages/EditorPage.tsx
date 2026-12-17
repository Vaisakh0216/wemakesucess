import { Brand } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountButton } from '../components/Account';
import { track } from '../analytics';
import { SignInGate } from '../components/SignInGate';
import { accessToken, useAuth } from '../cloud';
import { AtsReportScreen, ScoreRing } from '../components/AtsPanel';
import { Checkout } from '../components/Checkout';
import { Editor, type StepId } from '../components/Editor';
import { DesignToolbar } from '../components/DesignToolbar';
import { FinalPreview } from '../components/FinalPreview';
import { Preview, type Issue } from '../components/Preview';
import { priceLabel } from '../config';
import { getDoc, saveDoc } from '../docs';
import {
  adminUnlock,
  bindLegacyPurchases,
  claimUpi,
  downloadPdf,
  fetchConfig,
  isPaid,
  loadUnlock,
  paidTemplates,
  payWithRazorpay,
  purchasesFor,
  restorePurchase,
  saveUnlock,
  templateName,
  UNLOCK_EVENT,
  unlockFor,
  type ServerConfig,
  type Unlock,
} from '../payments';
import { Link } from '../router';
import { atsReport } from '../shared/ats';
import { plainText } from '../shared/render';
import { LIMITS, sampleFor, type Layout } from '../shared/resume';
import { isExampleName } from '../shared/examples';
import { ReviewAsk } from '../components/ReviewAsk';
import { markReviewAsked, shouldAskReview } from '../proof';
import { useResume } from '../useResume';


export function EditorPage({ docId }: { docId: string }) {
  const { resume, setPath, update, replace, undo, redo, canUndo, canRedo } = useResume(docId);
  const [title, setTitle] = useState(() => getDoc(docId)?.title ?? 'My Resume');
  const [step, setStep] = useState<StepId>('contact');
  const [atsOpen, setAtsOpen] = useState(() => new URLSearchParams(location.search).has('ats'));
  const [jd, setJdState] = useState(() => localStorage.getItem('wms.jd.' + docId) ?? '');
  const setJd = (v: string) => {
    setJdState(v);
    try {
      if (v.trim()) localStorage.setItem('wms.jd.' + docId, v);
      else localStorage.removeItem('wms.jd.' + docId);
    } catch {
      /* storage blocked */
    }
  };
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const auth = useAuth();
  const rid = docId;
  // Each design (template) is its own purchase. Purchases from before that rule cover the
  // design the resume has when first opened here.
  const [unlockVer, setUnlockVer] = useState(() => (bindLegacyPurchases(rid, resume.template), 0));
  useEffect(() => {
    const bump = () => setUnlockVer((v) => v + 1);
    addEventListener(UNLOCK_EVENT, bump);
    return () => removeEventListener(UNLOCK_EVENT, bump);
  }, []);
  const bought = useMemo(() => unlockFor(rid, resume.template), [rid, resume.template, unlockVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownedDesigns = useMemo(() => paidTemplates(rid), [rid, unlockVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const [adminFree, setAdminFree] = useState<Unlock | null>(null);
  const unlock = bought ?? adminFree;
  /** After a payment: the purchase is already saved; refresh what this page shows. */
  const setPaid = (u: Unlock | null) => (u?.admin ? setAdminFree(u) : setUnlockVer((v) => v + 1));
  const [cfg, setCfg] = useState<ServerConfig | null>(null);
  const paid = isPaid(unlock, cfg);
  // Bought in another design: this one is a new purchase.
  const otherDesignPaid = !paid && ownedDesigns.length > 0;
  // A bought resume belongs to the person named on it: their name can't be swapped for someone else's.
  // Any purchase of this resume (in any design) locks it.
  const owned = purchasesFor(rid).some((u) => !u.admin && !u.demo);
  const nameLocked = owned && !adminFree && !!resume.contact.name.trim();
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const say = useCallback((msg: string, ms = 2500) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  // The job description only changes the score once there is enough of it to read.
  const jdUsed = jd.trim().length >= 80 ? jd : '';
  const report = useMemo(() => atsReport(resume, { jd: jdUsed }), [resume, jdUsed]);
  const checks = report.checks;
  const pct = report.score;
  useEffect(() => {
    if (jdUsed) track('ats_jd_added', {}, docId);
  }, [!!jdUsed, docId]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo<Issue[]>(
    () => checks.filter((c) => !c.ok && c.section).map((c) => ({ section: c.section!, message: c.fix })),
    [checks],
  );
  // Page count as last measured by the preview, with the layout it was measured for,
  // so the fit loop never acts on a count from before its last change.
  const layoutKey = JSON.stringify(resume.layout);
  const [measured, setMeasured] = useState({ pages: 1, key: '' });
  const pages = measured.pages;
  // "Fit to 1 page": tighten one notch per render (spacing, then margins, then font
  // size) until the preview measures a single page or every setting is at its minimum.
  const [fitting, setFitting] = useState(false);
  useEffect(() => {
    if (!fitting || measured.key !== layoutKey) return;
    if (pages <= 1) {
      setFitting(false);
      say('Fits on one page');
      return;
    }
    const next = tighten(resume.layout);
    if (!next) {
      setFitting(false);
      say('Still more than one page at the tightest settings. Try shortening a few bullets.', 5000);
      return;
    }
    update((r) => void Object.assign(r.layout, next));
  }, [fitting, measured, layoutKey, pages, resume.layout, update, say]);

  // Drop-off analytics: what happened in the editor (never the resume's content).
  const seen = useRef(new Set<string>());
  const once = (key: string, fn: () => void) => {
    if (seen.current.has(key)) return;
    seen.current.add(key);
    fn();
  };
  useEffect(() => {
    once('open', () => track('editor_open', { paid: !!loadUnlock(rid), ats: pct, m: resume.market }, rid));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rid]);
  useEffect(() => once('step:' + step, () => track('step_view', { s: step }, rid)), [step, rid]);
  const firstResume = useRef(resume);
  useEffect(() => {
    if (resume !== firstResume.current) once('edited', () => track('resume_edited', {}, rid));
    const own = resume.contact.name.trim() && !isExampleName(resume.contact.name);
    if (own && pct >= 70) once('complete', () => track('resume_complete', { ats: pct, m: resume.market }, rid));
  }, [resume, pct, rid]);

  useEffect(() => {
    fetchConfig().then(setCfg);
    const q = new URLSearchParams(location.search);
    if (q.has('ats')) history.replaceState(null, '', location.pathname);
    if (q.has('imported')) {
      history.replaceState(null, '', location.pathname);
      say(
        q.get('note') ||
          (q.get('imported') === 'ai'
            ? 'Your CV is now an ATS-friendly resume. Check each section, then pick a design you like.'
            : 'Imported. Check each section: automatic reading is never perfect.'),
        8000,
      );
    }
  }, [say]);

  // Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z (or Ctrl+Y) for undo and redo, outside text fields
  // (inside a field the browser's own text undo applies).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable]')) return;
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) (e.preventDefault(), undo());
      else if ((k === 'z' && e.shiftKey) || k === 'y') (e.preventDefault(), redo());
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const [reviewOpen, setReviewOpen] = useState(false);
  const download = async (unlock = paid) => {
    if (!unlock || !cfg) return;
    setCheckoutOpen(false);
    say('Preparing your PDF…', 8000);
    try {
      const { how, why } = await downloadPdf(resume, unlock, cfg, await accessToken());
      track('pdf_download', { how, tpl: resume.template, ...(why ? { why } : {}) }, rid);
      say(how === 'file' ? 'PDF downloaded' : 'Choose “Save as PDF” in the print dialog.', 5000);
      // A real customer's first download of this resume: ask for a short review, once.
      if (!unlock.admin && !unlock.demo && auth.status === 'in' && shouldAskReview(rid)) {
        markReviewAsked(rid);
        track('review_ask', {}, rid);
        setTimeout(() => setReviewOpen(true), 2500);
      }
    } catch (e) {
      say(e instanceof Error ? e.message : 'Download failed. Please try again.', 6000);
    }
  };

  const pay = async () => {
    if (!cfg) return;
    const method = cfg.payments ? 'razorpay' : 'demo';
    track('pay_start', { method }, rid);
    try {
      await payNow();
    } catch (e) {
      const r = e instanceof Error ? e.message : String(e);
      track(/^(Could not (start|load)|Please sign in)/.test(r) ? 'pay_error' : 'pay_failed', { method, r: r.slice(0, 140) }, rid);
      throw e;
    }
  };

  const payNow = async () => {
    if (!cfg) return;
    if (!cfg.payments) {
      // Demo mode: no gateway configured on this server; simulate a payment.
      await new Promise((r) => setTimeout(r, 700));
      const u: Unlock = { rid, orderId: 'order_DEMO' + Math.random().toString(36).slice(2, 10).toUpperCase(), demo: true, tpl: resume.template };
      saveUnlock(u);
      setPaid(u);
      track('paid', { method: 'demo', product: 'resume', m: resume.market, tpl: resume.template, again: ownedDesigns.length > 0 }, rid);
      return;
    }
    const c = resume.contact;
    const u = await payWithRazorpay(
      rid,
      { name: c.name, email: c.email, contact: c.phone.replace(/[^\d+]/g, '') },
      'resume',
      await accessToken(),
      resume.template,
    );
    if (u) {
      setPaid(u);
      track('paid', { method: 'razorpay', product: 'resume', amount: cfg.amount, m: resume.market, tpl: resume.template, again: ownedDesigns.length > 0 }, rid);
    } else track('pay_dismiss', { method: 'razorpay' }, rid);
  };

  // Super admins download free: the server checks the account and signs an unlock.
  useEffect(() => {
    if (paid?.token || auth.status !== 'in') return;
    let live = true;
    accessToken()
      .then((t) => adminUnlock(rid, 'resume', t))
      .then((u) => live && u && setPaid(u));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status, !!paid?.token, rid]);

  // With sign-in switched on, a PDF needs an account: the purchase is saved there.
  const needsSignIn = auth.status === 'out';
  const [previewOpen, setPreviewOpen] = useState(false);
  // Finished but not bought: a bar that says so and leads to Download (85 of 115 finishers never clicked it).
  const ownName = !!resume.contact.name.trim() && !isExampleName(resume.contact.name);
  const [readyHidden, setReadyHidden] = useState(() => sessionStorage.getItem('wms.readyHidden.' + rid) === '1');
  const showReady = !paid && ownName && pct >= 60 && !readyHidden && !checkoutOpen && !gateOpen && !previewOpen;
  const onDownload = (via?: string) => {
    if (auth.status === 'loading') return say('Checking your account…');
    track('download_click', { paid: !!paid, ats: pct, pages, via, m: resume.market, ...(otherDesignPaid ? { new_design: true } : {}) }, rid);
    if (needsSignIn) {
      track('signin_gate', {}, rid);
      return setGateOpen(true);
    }
    if (paid) download();
    else setCheckoutOpen(true);
  };

  // The price was shown (once per opening of the checkout).
  useEffect(() => {
    if (checkoutOpen && cfg && !paid) track('checkout_open', { method: cfg.payments ? 'razorpay' : cfg.upi ? 'upi' : 'demo', ats: pct, pages, m: resume.market }, rid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutOpen, !!cfg]);

  // Back from signing in to buy: open the checkout (or download, if this document is already paid).
  const [wantsBuy, setWantsBuy] = useState(() => new URLSearchParams(location.search).get('buy') === '1');
  useEffect(() => {
    if (!wantsBuy || !cfg || auth.status === 'loading') return;
    setWantsBuy(false);
    history.replaceState(null, '', location.pathname);
    if (auth.status === 'in' || auth.status === 'off') {
      setCheckoutOpen(true);
    } else {
      // Carried here from Instagram or Facebook to sign in and pay: ask for the sign-in straight away,
      // instead of leaving them to find Download again.
      track('signin_gate', { via: 'carry' }, rid);
      setGateOpen(true);
    }
  }, [wantsBuy, cfg, auth.status, paid]);

  const toggleAts = () => {
    if (!atsOpen) track('ats_panel_open', { ats: pct }, rid);
    setAtsOpen(!atsOpen);
  };

  const copyText = async () => {
    const t = plainText(resume);
    try {
      await navigator.clipboard.writeText(t);
      track('copy_text', { paid: !!paid }, rid);
      say('Copied as plain text, ready to paste into job portals');
    } catch {
      say('Copy was blocked by the browser. Select the text and copy it manually.');
    }
  };

  return (
    <>
      <header className="top">
        <Brand />
        <Link href="/app" className="btn ghost small">
          ← My Documents
        </Link>
        <input
          className="doc-title"
          aria-label="Document name"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            saveDoc(docId, { title: e.target.value || 'Untitled' });
          }}
        />
        <div className="history" role="group" aria-label="History">
          <button className="icon-btn" type="button" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
            ↶
          </button>
          <button className="icon-btn" type="button" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
            ↷
          </button>
        </div>
        <span className="spacer" />
        <span className={'pill' + (paid ? ' paid' : '')} title={otherDesignPaid ? `You bought the ${ownedDesigns.map(templateName).join(', ')} design` : undefined}>
          {paid?.admin ? 'Admin: free download' : paid ? 'PDF unlocked' : otherDesignPaid ? 'New design · not paid' : 'Free preview'}
        </span>
        {paid && (
          <button className="btn" type="button" onClick={copyText}>
            Copy plain text
          </button>
        )}
        <button className="btn preview-btn" type="button" onClick={() => setPreviewOpen(true)} title="See the finished pages before you download">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" /><circle cx="8" cy="8" r="2" /></svg>
          <span>Preview</span>
        </button>
        <button className="btn primary" type="button" onClick={() => onDownload()}>
          Download PDF{!paid && <span className="price">· {priceLabel}</span>}
        </button>
        <ThemeToggle />
        <AccountButton />
      </header>

      <main className="work">
        <Editor
          resume={resume}
          step={step}
          onStep={(s) => {
            setStep(s);
            showFormTop();
          }}
          setPath={setPath}
          update={update}
          onReset={() => {
            const ex = sampleFor(resume.market);
            replace(nameLocked ? { ...ex, contact: { ...ex.contact, name: resume.contact.name } } : ex);
            say('Loaded the example resume. Undo to get yours back.');
          }}
          onDownload={() => onDownload()}
          onPreview={() => setPreviewOpen(true)}
          priceLabel={priceLabel}
          nameLocked={nameLocked}
        />
        <section className="stage" aria-label="Live preview">
          <DesignToolbar
            resume={resume}
            update={update}
            setPath={setPath}
            pages={pages}
            onFitOnePage={() => setFitting(true)}
            paidTemplates={adminFree ? undefined : ownedDesigns}
          >
            <button className="score" type="button" aria-expanded={atsOpen} onClick={() => toggleAts()}>
              <ScoreRing pct={pct} />
              <span>ATS score</span>
            </button>
          </DesignToolbar>
          <Preview
            resume={resume}
            watermark={!paid}
            issues={issues}
            onPages={(n) => setMeasured({ pages: n, key: layoutKey })}
            onIssue={(sec) => {
              setStep(STEP_FOR[sec] ?? 'more');
              showFormTop();
            }}
          />
        </section>
      </main>

      {!atsOpen && !previewOpen && (
        <button className={'ats-fab' + (showReady ? ' raised' : '')} type="button" onClick={() => toggleAts()} aria-label={`ATS score ${pct}. See what to fix`}>
          <ScoreRing pct={pct} />
          <span>
            ATS score
            {report.fixes.length > 0 && <small>{report.fixes.length} to fix</small>}
          </span>
        </button>
      )}
      {showReady && (
        <div className="ready-bar" role="region" aria-label="Your resume is ready">
          <span className="ready-tick" aria-hidden="true">✓</span>
          <p>
            <b>Your resume is ready</b>
            <span>ATS score {pct}%. Download the clean PDF, no watermark.</span>
          </p>
          <button className="btn ghost small" type="button" onClick={() => setPreviewOpen(true)}>
            Preview
          </button>
          <button className="btn primary small" type="button" onClick={() => onDownload('ready_bar')}>
            Download · {priceLabel}
          </button>
          <button
            className="icon-btn"
            type="button"
            aria-label="Hide"
            onClick={() => {
              setReadyHidden(true);
              sessionStorage.setItem('wms.readyHidden.' + rid, '1');
            }}
          >
            ✕
          </button>
        </div>
      )}
      {atsOpen && (
        <AtsReportScreen
          report={report}
          name={ownName ? resume.contact.name : ''}
          jd={jd}
          onJd={setJd}
          onClose={() => setAtsOpen(false)}
          onFix={(sec) => {
            track('ats_fix_click', { s: sec }, rid);
            setAtsOpen(false);
            setStep(STEP_FOR[sec] ?? 'more');
            showFormTop();
          }}
        />
      )}
      {gateOpen && <SignInGate thing="resume" doc={{ title, data: resume }} docId={rid} onClose={() => setGateOpen(false)} />}
      {checkoutOpen && cfg && (
        <Checkout
          live={cfg.payments}
          testKeys={cfg.testMode}
          unlock={paid}
          onClose={() => setCheckoutOpen(false)}
          onPay={pay}
          onRestore={async (orderId) => {
            const u = await restorePurchase(rid, orderId);
            setPaid(u);
            if (u.tpl && u.tpl !== resume.template)
              throw new Error(`Restored. That order is for the ${templateName(u.tpl)} design: switch to it to download free.`);
          }}
          upi={cfg.payments ? null : cfg.upi}
          docId={rid}
          onUpiClaim={async (utr) => {
            setPaid(await claimUpi(rid, utr, 'resume', { name: resume.contact.name, email: resume.contact.email }, await accessToken(), resume.template));
            track('upi_claim', { product: 'resume' }, rid);
          }}
          onDownload={() => download()}
          who={ownName ? resume.contact.name : ''}
          ats={pct}
          onPreview={() => setPreviewOpen(true)}
          design={templateName(resume.template)}
          owned={
            paid
              ? []
              : ownedDesigns.map((t) => ({
                  name: templateName(t),
                  onSwitch: () =>
                    update((x) => {
                      x.template = t as typeof x.template;
                    }),
                }))
          }
        />
      )}
      {reviewOpen && (
        <ReviewAsk docId={rid} name={resume.contact.name} role={resume.contact.title} city={resume.contact.location} onClose={() => setReviewOpen(false)} />
      )}
      {previewOpen && (
        <FinalPreview
          resume={resume}
          watermark={!paid}
          downloadLabel={paid ? 'Download PDF' : `Download PDF · ${priceLabel}`}
          onClose={() => setPreviewOpen(false)}
          onDownload={() => {
            setPreviewOpen(false);
            onDownload();
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}

/**
 * Shows the top of the newly chosen section. On desktop the form scrolls on its own; on phones the page scrolls,
 * so bring the form's top just under the sticky section tabs instead of leaving the reader at the bottom.
 */
function showFormTop() {
  const form = document.getElementById('form');
  if (!form) return;
  form.scrollTo(0, 0);
  const tabs = form.previousElementSibling as HTMLElement | null;
  const gap = form.getBoundingClientRect().top - (tabs?.offsetHeight ?? 0);
  if (gap < 0) window.scrollBy({ top: gap, behavior: 'smooth' });
}

const STEP_FOR: Partial<Record<Issue['section'], StepId>> = {
  contact: 'contact',
  summary: 'summary',
  experience: 'experience',
  education: 'education',
  skills: 'skills',
  projects: 'extras',
};

const round = (v: number) => Math.round(v * 1000) / 1000;

/** One notch tighter, or null when everything is already at its minimum. */
export function tighten(l: Layout): Partial<Layout> | null {
  if (l.spacing > LIMITS.spacing[0]) return { spacing: round(Math.max(LIMITS.spacing[0], l.spacing - 0.1)) };
  if (l.margin > LIMITS.margin[0]) return { margin: Math.max(LIMITS.margin[0], l.margin - 2) };
  if (l.fontScale > LIMITS.fontScale[0]) return { fontScale: round(Math.max(LIMITS.fontScale[0], l.fontScale - 0.025)) };
  return null;
}

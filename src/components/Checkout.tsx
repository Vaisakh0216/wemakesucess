import { useState } from 'react';
import { markAsked, shouldAskWhy, track } from '../analytics';
import { COVER_PRICE_INR, coverPriceLabel, PRICE_INR, priceLabel, REFUND_DAYS, SHOW_LEGAL, WHATSAPP_NUMBER } from '../config';
import type { Unlock } from '../payments';
import { Modal } from './Modal';
import { UpiPay } from './UpiPay';

interface Props {
  /** Real Razorpay checkout is configured on the server. */
  live: boolean;
  /** Razorpay test keys (no real money). */
  testKeys: boolean;
  unlock: Unlock | null;
  onClose: () => void;
  onPay: () => Promise<void>;
  onRestore: (orderId: string) => Promise<void>;
  onDownload: () => void;
  /** What is being unlocked. */
  product?: 'resume' | 'cover';
  /** Pay by UPI QR to this ID instead of Razorpay (while Razorpay is not set up). */
  upi?: { id: string; name: string } | null;
  docId?: string;
  onUpiClaim?: (utr: string) => Promise<void>;
  /** The candidate's name and ATS score, so the checkout talks about their resume. */
  who?: string;
  ats?: number;
  /** Opens the free full-page preview (the checkout closes first). */
  onPreview?: () => void;
  /** Paying to see an uploaded CV's ATS score: same ₹299 resume pass, worded for the score. */
  scoreCheck?: { issues: number };
  /** The resume design being bought, e.g. "Modern". Each design is its own purchase. */
  design?: string;
  /** Designs already bought for this resume, by name, and a way back to one of them. */
  owned?: { name: string; onSwitch: () => void }[];
}

/** First name, when the resume has a real one. */
const first = (name?: string) => {
  const n = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return n && n.length <= 20 ? n : '';
};

/** Answers to "what stopped you from paying?", shown when someone closes the checkout without paying. */
export const WHY_NOT: { id: string; label: (price: string) => string }[] = [
  { id: 'price', label: (p) => `${p} is too much for me` },
  { id: 'not_ready', label: () => 'My resume is not finished yet' },
  { id: 'see_pdf', label: () => 'I want to see the PDF before paying' },
  { id: 'free', label: () => 'I expected it to be free' },
  { id: 'payment', label: () => 'Payment did not work for me' },
  { id: 'trust', label: () => 'Not sure about paying online here' },
  { id: 'later', label: () => 'I will pay later' },
  { id: 'other', label: () => 'Something else' },
];

export function Checkout({ live, testKeys, unlock, onClose: close, onPay, onRestore, onDownload, product = 'resume', upi, docId = '', onUpiClaim, who, ats, onPreview, scoreCheck, design, owned = [] }: Props) {
  const price = product === 'cover' ? coverPriceLabel : priceLabel;
  const thing = product === 'cover' ? 'cover letter' : 'resume';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');

  // Closing without paying: ask once what stopped them, then close.
  const onClose = () => {
    if (unlock) return close();
    if (!asking && docId && shouldAskWhy(docId)) {
      markAsked(docId);
      setAsking(true);
      return;
    }
    track('checkout_close', { product, asked: asking }, docId || undefined);
    close();
  };
  const answer = (id: string, text = '') => {
    track('exit_reason', { r: id, product, ...(text.trim() ? { t: text.trim().slice(0, 280) } : {}) }, docId || undefined);
    track('checkout_close', { product, asked: true, answered: true }, docId || undefined);
    close();
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (unlock) {
    return (
      <Modal onClose={onClose} labelledBy="mt">
        <div className="mb">
          <div className="success">
            <div className="big">✓</div>
            <h3 id="mt">{unlock.admin ? 'Admin: free download' : unlock.demo ? 'Demo payment complete' : unlock.upi ? 'Thank you! PDF unlocked' : 'Payment successful'}</h3>
            {unlock.admin ? (
              <p>Your account is a super admin, so this PDF is free. Nothing is charged or recorded as a payment.</p>
            ) : unlock.upi ? (
              <p>
                UPI reference <span className="mono">{unlock.orderId.replace(/^upi_/, '')}</span>. We match every reference
                with our bank statement.
              </p>
            ) : (
              <p>
                Order <span className="mono">{unlock.orderId}</span>. Keep this id to restore your purchase.
              </p>
            )}
          </div>
          <button className="btn primary wide" type="button" onClick={onDownload}>
            Download PDF
          </button>
          <button className="btn ghost small" type="button" onClick={onClose}>
            Keep editing
          </button>
        </div>
      </Modal>
    );
  }

  if (asking) {
    return (
      <Modal onClose={onClose} labelledBy="mt">
        <div className="mh">
          <div style={{ flex: 1 }}>
            <h3 id="mt">Before you go: what stopped you today?</h3>
            <p>One tap helps us make aiBuildCV better. Your resume stays saved either way.</p>
          </div>
          <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="mb">
          <div className="why-list" role="group" aria-label="Reasons">
            {WHY_NOT.map((w) => (
              <button
                key={w.id}
                type="button"
                className={'why' + (why === w.id ? ' on' : '')}
                aria-pressed={why === w.id}
                onClick={() => (w.id === 'other' || w.id === 'payment' ? setWhy(w.id) : answer(w.id))}
              >
                {w.label(price)}
              </button>
            ))}
          </div>
          {(why === 'other' || why === 'payment') && (
            <form
              className="why-more"
              onSubmit={(e) => {
                e.preventDefault();
                answer(why, note);
              }}
            >
              <label htmlFor="whyNote">{why === 'payment' ? 'What went wrong? (optional)' : 'Tell us in a few words (optional)'}</label>
              <textarea id="whyNote" rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn primary" type="submit">
                Send
              </button>
            </form>
          )}
          <button className="btn ghost small" type="button" onClick={onClose}>
            Skip
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose} labelledBy="mt">
      <div className="mh">
        <div style={{ flex: 1 }}>
          {scoreCheck ? (
            <>
              <h3 id="mt">{first(who) ? `${first(who)}, your ATS report is ready` : 'Your ATS report is ready'}</h3>
              <p>
                We found {scoreCheck.issues} {scoreCheck.issues === 1 ? 'issue' : 'issues'}. Pay once to see your score, every fix, and your CV
                rebuilt in an ATS-safe template. No subscription.
              </p>
            </>
          ) : owned.length > 0 && design ? (
            <>
              <h3 id="mt">Download in the {design} design</h3>
              <p>
                You bought this resume in the {owned.map((o) => o.name).join(' and ')} design. That stays free to download. Each new design is{' '}
                {price}, once.
              </p>
            </>
          ) : (
            <>
              <h3 id="mt">{first(who) ? `${first(who)}, your ${thing} is ready` : `Your ${thing} is ready`}</h3>
              <p>
                {ats != null && ats >= 70 ? `ATS score ${ats}%. ` : ''}Pay once to download the clean PDF, without the preview watermark. No subscription.
              </p>
            </>
          )}
        </div>
        <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="mb">
        <div className="amount">
          <span>{scoreCheck ? 'ATS report + resume pass' : design ? `aiBuildCV PDF pass · ${design} design` : 'aiBuildCV PDF pass'}</span>
          <b>{price}</b>
        </div>
        <ul className="perks">
          {scoreCheck && (
            <>
              <li>Your exact ATS score, by category</li>
              <li>Every fix, ranked by how many points it adds</li>
              <li>Your CV rebuilt in an ATS-safe template, ready to edit</li>
            </>
          )}
          <li>
            Unlimited PDF downloads of this {thing}
            {design ? ` in the ${design} design` : ''}, forever
          </li>
          {!scoreCheck && <li>Edit any time, then re-download free</li>}
          {!scoreCheck && <li>Text-based PDF that ATS can read</li>}
          <li>{upi && !live ? 'Pay by any UPI app' : 'Pay by UPI, card, netbanking or wallet'}</li>
        </ul>
        {!live && !upi && (
          <div className="testband">
            <b>Demo mode.</b> Payments are not set up on this server yet, so nothing is charged.
          </div>
        )}
        {live && testKeys && (
          <div className="testband">
            <b>Razorpay test mode.</b> Use Razorpay's test UPI ID <span className="mono">success@razorpay</span> or a
            test card. No real money moves.
          </div>
        )}
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        {onPreview && (
          <button
            className="btn ghost small see-free"
            type="button"
            onClick={() => {
              track('checkout_preview', { product }, docId || undefined);
              close();
              onPreview();
            }}
          >
            See every page free before you pay →
          </button>
        )}
        {owned.map((o) => (
          <button
            key={o.name}
            className="btn wide"
            type="button"
            onClick={() => {
              track('design_switch_back', { product }, docId || undefined);
              o.onSwitch();
              close();
            }}
          >
            Switch back to {o.name} and download free
          </button>
        ))}
        {upi && !live && onUpiClaim ? (
          <UpiPay
            upi={upi}
            rupees={product === 'cover' ? COVER_PRICE_INR : PRICE_INR}
            docId={docId}
            thing={thing}
            busy={busy}
            onClaim={(utr) => run(() => onUpiClaim(utr))}
          />
        ) : (
          <button className="btn primary wide" type="button" disabled={busy} onClick={() => run(onPay)}>
            {busy ? 'Please wait…' : scoreCheck ? `Pay ${price} & see my score` : `Pay ${price} & download`}
          </button>
        )}
        {REFUND_DAYS > 0 && (
          <p className="refund-line">Not happy with your PDF? Full refund within {REFUND_DAYS} days, no questions asked.</p>
        )}
        <div className="trust" aria-label="Payment security">
          <span>🔒 Secure payment by Razorpay</span>
          <span>UPI · GPay · PhonePe · Paytm · Cards</span>
          <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi, I have a question about paying for my resume on aiBuildCV.')}`} target="_blank" rel="noopener noreferrer">
            Questions? Chat on WhatsApp
          </a>
        </div>
        {SHOW_LEGAL && (
          <p className="fine">
            By paying you agree to the <a href="/legal/terms.html" target="_blank">Terms</a> and{' '}
            <a href="/legal/refunds.html" target="_blank">Refund policy</a>.
          </p>
        )}
        {live &&
          (restoring ? (
            <form
              className="restore"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => onRestore(orderId.trim()));
              }}
            >
              <div className="field">
                <label htmlFor="orderId">Razorpay order id from your receipt</label>
                <input id="orderId" value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="order_…" />
              </div>
              <button className="btn" type="submit" disabled={busy || !orderId.trim()}>
                Restore
              </button>
            </form>
          ) : (
            <button className="btn ghost small" type="button" onClick={() => setRestoring(true)}>
              Already paid for this {thing}{design ? ' design' : ''}? Restore your purchase
            </button>
          ))}
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import { setAfterSignIn, signInWithGoogle } from '../cloud';
import { SHOW_EMAIL_LOGIN } from '../config';
import { navigate } from '../router';
import { Modal } from './Modal';
import { OpenInBrowser } from './OpenInBrowser';
import { inAppBrowser } from '../carry';
import type { Resume } from '../shared/resume';
import type { CheckRecord } from '../checks';

export function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/**
 * Shown when someone who is not signed in asks for a PDF. After signing in they
 * come straight back to this document with the checkout open (?buy=1).
 */
export function SignInGate({
  thing,
  onClose,
  doc,
  docId,
  check,
}: {
  thing: 'resume' | 'cover letter' | 'score';
  onClose: () => void;
  /** The resume, so an in-app browser can carry it to Chrome or Safari. */
  doc?: { title: string; data: Resume };
  docId?: string;
  /** An ATS score check being paid for: carried along with the resume, and the copy talks about the score. */
  check?: CheckRecord;
}) {
  const inApp = !!inAppBrowser();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const back = () => setAfterSignIn(location.pathname + '?buy=1');

  return (
    <Modal onClose={onClose} labelledBy="sg">
      <div className="mh">
        <div style={{ flex: 1 }}>
          <h3 id="sg">{check ? 'Sign in to unlock your score' : 'Sign in to download'}</h3>
          <p>
            {check
              ? 'Your purchase is saved to your account, with your rebuilt resume, so you can open it again on any device.'
              : `Your PDF purchase is saved to your account, so you can download this ${thing} again on any device.`}
          </p>
        </div>
        <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="mb">
        {inApp && <OpenInBrowser doc={doc} docId={docId} buy check={check} />}
        <button
          type="button"
          className={'btn wide google' + (inApp ? ' ghost small' : '')}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            back();
            try {
              await signInWithGoogle();
            } catch (e) {
              setErr(e instanceof Error ? e.message : 'Could not start Google sign-in.');
              setBusy(false);
            }
          }}
        >
          <GoogleLogo />
          {inApp ? 'Try Google sign-in here anyway' : 'Continue with Google'}
        </button>
        {SHOW_EMAIL_LOGIN && (
        <button
          type="button"
          className="btn wide"
          onClick={() => {
            back();
            navigate('/login');
          }}
        >
          Sign in with email
        </button>
        )}
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        <p className="fine">{check ? 'Your check is saved.' : `Your ${thing} is saved.`} You will come straight back here after signing in.</p>
      </div>
    </Modal>
  );
}

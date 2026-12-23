import { useState } from 'react';
import { track } from '../analytics';
import { carryLink, chromeIntent, inAppBrowser, isAndroid } from '../carry';
import { hasPassport, type Resume } from '../shared/resume';
import type { CheckRecord } from '../checks';

/**
 * Inside Instagram or Facebook, Google sign-in is blocked. This moves the visitor to
 * Chrome (Android, one tap) or Safari (iPhone, copy the link), bringing the resume along.
 */
export function OpenInBrowser({ doc, buy, docId, check }: { doc?: { title: string; data: Resume }; buy?: boolean; docId?: string; check?: CheckRecord }) {
  const app = inAppBrowser();
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!app) return null;
  const appName = app === 'instagram' ? 'Instagram' : app === 'facebook' ? 'Facebook' : 'this app';
  const link = async () => {
    if (!doc) return { url: location.href, photoDropped: false };
    return carryLink(doc, buy, check);
  };

  const android = isAndroid();
  return (
    <div className="inapp">
      <p className="inapp-why">
        <b>Google sign-in does not work inside {appName}.</b> Open this page in {android ? 'Chrome' : 'Safari'}
        {check ? ' to sign in and see your score. Your check comes with you.' : doc ? ' to sign in and download. Your resume comes with you.' : ' to sign in.'}
        {doc && hasPassport(doc.data) && ' For your safety the link leaves out your passport details, so add them again there.'}
      </p>
      {android ? (
        <button
          type="button"
          className="btn primary wide"
          onClick={async () => {
            const { url, photoDropped } = await link();
            track('open_in_browser', { app, os: 'android', photo_dropped: photoDropped }, docId);
            if (photoDropped) setNote('Your photo was too large to carry over. Add it again in Chrome.');
            location.href = chromeIntent(url);
          }}
        >
          Open in Chrome
        </button>
      ) : (
        <>
          <button
            type="button"
            className="btn primary wide"
            onClick={async () => {
              const { url, photoDropped } = await link();
              track('open_in_browser', { app, os: 'ios', photo_dropped: photoDropped }, docId);
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                if (photoDropped) setNote('Your photo was too large to carry over. Add it again in Safari.');
              } catch {
                setNote('Could not copy. Tap ••• at the top, then "Open in external browser".');
              }
            }}
          >
            {copied ? 'Link copied ✓' : 'Copy link to open in Safari'}
          </button>
          <p className="inapp-steps">
            {copied
              ? 'Now open Safari, paste the link in the address bar and go.'
              : doc
                ? 'Then paste it in Safari. This link brings your resume with it.'
                : 'Or tap ••• at the top right, then "Open in external browser".'}
          </p>
        </>
      )}
      {note && <p className="inapp-steps">{note}</p>}
    </div>
  );
}

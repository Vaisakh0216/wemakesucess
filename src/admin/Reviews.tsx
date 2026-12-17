import { useState } from 'react';
import { adminApi, when, type ReviewStatus } from './api';
import { ErrorBox, useLoad } from './ui';

/** Customer reviews from after a download. Only approved ones with consent show on the landing page. */
export function ReviewsTab({ onError }: { onError: (e: Error | null) => void }) {
  const { data, error, loading, reload } = useLoad(() => adminApi.reviews(), []);
  const [busy, setBusy] = useState<number | null>(null);
  const set = async (id: number, status: ReviewStatus) => {
    setBusy(id);
    try {
      await adminApi.setReview(id, status);
      reload();
    } catch (e) {
      onError(e as Error);
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <h2 className="adm-h">Reviews</h2>
      <p className="adm-muted adm-help">
        Customers are asked once, after their first download. A review appears on the landing page only when they agreed to be quoted and you approve it. Only first
        name, role and city are shown.
      </p>
      <ErrorBox error={error} retry={reload} onError={onError} />
      {loading && !data && <p className="adm-muted">Loading…</p>}
      {data && !data.length && <p className="adm-muted">No reviews yet.</p>}
      {data && data.length > 0 && (
        <ul className="adm-reviews">
          {data.map((r) => (
            <li key={r.id} className="adm-card">
              <div className="adm-bar">
                <b>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</b>
                <span className={'adm-pill' + (r.status === 'approved' ? ' verified' : r.status === 'pending' ? ' pending' : '')}>{r.status}</span>
                {!r.consent && <span className="adm-pill">no consent to show</span>}
                <span className="spacer" />
                <span className="adm-muted">{when(r.created_at)}</span>
              </div>
              <p>“{r.body}”</p>
              <p className="adm-muted">
                Shown as: {[r.name, r.role, r.city].filter(Boolean).join(' · ') || 'aiBuildCV user'} · {r.email ?? 'unknown account'}
              </p>
              <div className="adm-bar">
                {r.status !== 'approved' && (
                  <button type="button" className="btn primary small" disabled={!r.consent || busy === r.id} onClick={() => set(r.id, 'approved')}>
                    Show on site
                  </button>
                )}
                {r.status !== 'hidden' && (
                  <button type="button" className="btn small" disabled={busy === r.id} onClick={() => set(r.id, 'hidden')}>
                    Hide
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import { useState } from 'react';
import { track } from '../analytics';
import { submitTestimonial } from '../proof';
import { Modal } from './Modal';

/**
 * Asked once, after a customer's first download of a resume. The review is only
 * shown on the site if they tick the box AND an admin approves it, and then only
 * with their first name, role and city.
 */
export function ReviewAsk({
  docId,
  name,
  role,
  city,
  onClose,
}: {
  docId: string;
  name: string;
  role: string;
  city: string;
  onClose: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [first, setFirst] = useState(name.trim().split(/\s+/)[0] ?? '');
  const [job, setJob] = useState(role);
  const [place, setPlace] = useState(city.split(',')[0]?.trim() ?? '');
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  const send = async () => {
    if (!rating || !body.trim()) return;
    setState('busy');
    const ok = await submitTestimonial({ docId, rating, body: body.trim(), firstName: first, role: job, city: place, consent });
    track('review_sent', { rating, consent }, docId);
    setState(ok ? 'done' : 'error');
  };

  return (
    <Modal onClose={onClose} labelledBy="rv">
      <div className="mh">
        <div style={{ flex: 1 }}>
          <h3 id="rv">{state === 'done' ? 'Thank you!' : 'How was aiBuildCV?'}</h3>
          <p>{state === 'done' ? 'Your review helps other job seekers decide. All the best with your applications.' : 'Your resume is downloaded. A one-line review helps other job seekers.'}</p>
        </div>
        <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      {state === 'done' ? (
        <div className="mb">
          <button className="btn primary wide" type="button" onClick={onClose}>
            Done
          </button>
        </div>
      ) : (
        <div className="mb review-ask">
          <div className="stars-pick" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>
                ★
              </button>
            ))}
          </div>
          <label className="field">
            <span>Your review</span>
            <textarea rows={3} maxLength={600} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What did you like? What could be better?" />
          </label>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>aiBuildCV may show my review on its website with the details below</span>
          </label>
          {consent && (
            <div className="review-who">
              <label className="field">
                <span>First name</span>
                <input value={first} maxLength={40} onChange={(e) => setFirst(e.target.value)} />
              </label>
              <label className="field">
                <span>Role</span>
                <input value={job} maxLength={80} onChange={(e) => setJob(e.target.value)} />
              </label>
              <label className="field">
                <span>City</span>
                <input value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} />
              </label>
            </div>
          )}
          {state === 'error' && (
            <p className="err" role="alert">
              Could not send your review. Please try again.
            </p>
          )}
          <button className="btn primary wide" type="button" disabled={!rating || !body.trim() || state === 'busy'} onClick={send}>
            {state === 'busy' ? 'Sending…' : 'Send review'}
          </button>
          <p className="fine">Only your first name, role and city are ever shown, never your email, phone or resume.</p>
        </div>
      )}
    </Modal>
  );
}

import { useState } from 'react';
import { MARKETS, type MarketId } from '../shared/resume';
import { chosenMarket, setMarket, useMarket } from '../market';
import { Modal } from './Modal';

/** Two big buttons: India or UAE. */
function Choices({ value, onPick }: { value: MarketId | null; onPick: (m: MarketId) => void }) {
  return (
    <div className="mk-choices">
      {MARKETS.map((m) => (
        <button key={m.id} type="button" className="mk-choice" aria-pressed={value === m.id} onClick={() => onPick(m.id)}>
          <span className="mk-flag" aria-hidden="true">
            {m.flag}
          </span>
          <span className="mk-text">
            <b>{m.name}</b>
            <small>{m.places}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * First visit: "Where are you looking for your dream job?" Asked once; the answer sets the
 * example resume, hints and hiring details for new resumes. Ad links with ?market= skip it.
 */
export function MarketWelcome() {
  const [open, setOpen] = useState(() => chosenMarket() === null);
  if (!open) return null;
  const pick = (m: MarketId, via: string) => {
    setMarket(m, via);
    setOpen(false);
  };
  return (
    <Modal onClose={() => pick('in', 'dismiss')} labelledBy="mk-title">
      <div className="mk-welcome">
        <h3 id="mk-title">Where are you looking for your dream job?</h3>
        <p className="muted small">We’ll tailor the resume format, examples and tips to that job market. You can change it any time.</p>
        <Choices value={null} onPick={(m) => pick(m, 'welcome')} />
      </div>
    </Modal>
  );
}

/** Small "Jobs in: India / UAE" switch for the landing page. */
export function MarketPill() {
  const m = useMarket() ?? 'in';
  return (
    <div className="mk-pill" role="group" aria-label="Where you are applying">
      <span>Jobs in</span>
      {MARKETS.map((x) => (
        <button key={x.id} type="button" aria-pressed={m === x.id} onClick={() => setMarket(x.id, 'pill')}>
          {x.flag} {x.name}
        </button>
      ))}
    </div>
  );
}

/** The editor's country switch for one resume. Switching keeps every word; only hiring details, headings and tips change. */
export function MarketSwitch({ value, onChange }: { value: MarketId; onChange: (m: MarketId) => void }) {
  return (
    <div className="field">
      <span className="label">Where are you applying?</span>
      <div className="seg" role="group" aria-label="Target job market">
        {MARKETS.map((x) => (
          <button key={x.id} type="button" aria-pressed={value === x.id} onClick={() => onChange(x.id)}>
            {x.flag} {x.name}
          </button>
        ))}
      </div>
    </div>
  );
}

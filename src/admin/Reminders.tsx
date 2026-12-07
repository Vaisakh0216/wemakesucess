import { useEffect, useMemo, useState } from 'react';
import { priceLabel, SUPPORT_EMAIL } from '../config';
import { adminApi, when, type Journey } from './api';
import { ErrorBox } from './ui';

/** Emails already sent a reminder from this browser, with the date. */
const SENT_KEY = 'adm.reminded.v1';
const loadSent = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
  } catch {
    return {};
  }
};

export const REMINDER_SUBJECT = 'Your resume is ready to download';
export const reminderBody = () =>
  [
    'Hi,',
    '',
    'You finished your resume on aiBuildCV. It is saved in your account, ready to download.',
    '',
    `Sign in at https://www.aibuildcv.com/app to download the clean PDF. It is ${priceLabel} once, and you can download it again any time, even after edits.`,
    '',
    'If something stopped you, just reply to this email or message us on WhatsApp: +91 98475 57668.',
    '',
    'Team aiBuildCV',
  ].join('\n');

/** Signed-in people who finished a resume (or got further) but never paid, newest first. */
export function pickReminders(rows: Journey[]): { email: string; furthest: number; last_at: string }[] {
  const seen = new Set<string>();
  const out: { email: string; furthest: number; last_at: string }[] = [];
  for (const j of rows)
    if (j.email && j.furthest >= 5 && j.furthest < 9 && !seen.has(j.email.toLowerCase())) {
      seen.add(j.email.toLowerCase());
      out.push({ email: j.email, furthest: j.furthest, last_at: j.last_at });
    }
  return out;
}

/**
 * The reminder list: you send the email yourself, from Gmail, with everyone in Bcc.
 * Nothing is sent from the site.
 */
export function Reminders({ days, onError }: { days: number; onError: (e: Error | null) => void }) {
  const [rows, setRows] = useState<Journey[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [sent, setSent] = useState(loadSent);
  const [onlyNew, setOnlyNew] = useState(true);
  const [copied, setCopied] = useState('');

  const load = async () => {
    setError(null);
    try {
      const all: Journey[] = [];
      for (let off = 0; off < 2000; off += 100) {
        const page = await adminApi.journeys(days, 'editor', off, 100);
        all.push(...page);
        if (page.length < 100 || off + 100 >= (page[0]?.total ?? 0)) break;
      }
      setRows(all);
    } catch (e) {
      setError(e as Error);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const people = useMemo(() => pickReminders(rows ?? []), [rows]);
  const list = onlyNew ? people.filter((p) => !sent[p.email]) : people;
  const emails = list.map((p) => p.email);

  const markSent = () => {
    const today = new Date().toISOString().slice(0, 10);
    const next = { ...sent, ...Object.fromEntries(emails.map((e) => [e, today])) };
    localStorage.setItem(SENT_KEY, JSON.stringify(next));
    setSent(next);
  };
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      /* ignore */
    }
  };
  const gmail = `https://mail.google.com/mail/?authuser=${encodeURIComponent(SUPPORT_EMAIL)}&view=cm&fs=1&bcc=${encodeURIComponent(emails.join(','))}&su=${encodeURIComponent(
    REMINDER_SUBJECT,
  )}&body=${encodeURIComponent(reminderBody())}`;

  return (
    <>
      <h2 className="adm-h">Remind finished, unpaid resumes</h2>
      <p className="adm-muted adm-help">
        Signed-in people who finished a resume in the last {days} days but did not pay. Send them one email from {SUPPORT_EMAIL} (sign in to it in this browser first), with
        everyone in Bcc so they cannot see each other. People you have sent to from this browser are hidden.
      </p>
      <ErrorBox error={error} retry={load} onError={onError} />
      {rows && (
        <div className="adm-card adm-remind">
          <div className="adm-bar">
            <b>
              {emails.length} {emails.length === 1 ? 'person' : 'people'}
            </b>
            <label className="adm-muted">
              <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} /> Only people not reminded yet
            </label>
            <span className="spacer" />
            <button type="button" className="btn small" disabled={!emails.length} onClick={() => copy('emails', emails.join(', '))}>
              {copied === 'emails' ? 'Copied ✓' : 'Copy emails'}
            </button>
            <button type="button" className="btn small" onClick={() => copy('message', `${REMINDER_SUBJECT}\n\n${reminderBody()}`)}>
              {copied === 'message' ? 'Copied ✓' : 'Copy message'}
            </button>
            <a
              className={'btn primary small' + (emails.length ? '' : ' disabled')}
              href={emails.length ? gmail : undefined}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => emails.length && markSent()}
            >
              Write in Gmail
            </a>
          </div>
          {list.length > 0 && (
            <ul className="adm-remind-list">
              {list.map((p) => (
                <li key={p.email}>
                  <span>{p.email}</span>
                  <span className="adm-muted">
                    {p.furthest >= 7 ? 'saw the price' : p.furthest === 6 ? 'clicked Download' : 'finished'} · {when(p.last_at)}
                    {sent[p.email] ? ` · reminded ${sent[p.email]}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

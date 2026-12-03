import { useEffect, useRef, useState, type FormEvent } from 'react';
import { expertPriceLabel, WHATSAPP_NUMBER } from '../config';
import { navigate } from '../router';

/** Opens the chat from anywhere on the page (for example the expert writing card in Pricing). */
export const openExpertChat = () => dispatchEvent(new Event('wms-expert-chat'));

const NAME_KEY = 'wms-chat-name';
const SEEN_KEY = 'wms-chat-seen';

type Step = 'name' | 'offer' | 'yes' | 'no';
type Msg = { from: 'bot' | 'me'; text: string };

function load(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: the chat still works for this visit */
  }
}

let audio: AudioContext | null = null;

/** Short two-note chime for a new bot message, made in the browser (no sound file to download). */
export function chime() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume(); // browsers stay silent until the visitor has tapped the page
    const now = audio.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      const t = now + i * 0.09;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain).connect(audio!.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  } catch {
    /* no Web Audio: stay silent */
  }
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** wa.me link with the request already typed in. */
export function whatsappLink(name: string) {
  const text = `Hi, I'm ${name}. I'd like the expert resume writing service (${expertPriceLabel}) from aiBuildCV.`;
  return `https://wa.me/${WHATSAPP_NUMBER.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

const offerText = (name: string) =>
  `Nice to meet you, ${name}! Would you like one of our experts to write your resume for you? It's ${expertPriceLabel}, and they'll make it ATS-friendly and tailored to the jobs you want.`;

/** Scripted chat (no AI): greets the visitor, asks their name, offers the ₹599 expert writing service and hands off to WhatsApp. */
export function ExpertChat() {
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const known = load(NAME_KEY);
  const [name, setName] = useState(known);
  const [draft, setDraft] = useState('');
  const [step, setStep] = useState<Step>(known ? 'offer' : 'name');
  const [msgs, setMsgs] = useState<Msg[]>(() =>
    known
      ? [{ from: 'bot', text: `${greeting()}, ${known}! Welcome back to aiBuildCV.` }, { from: 'bot', text: offerText(known) }]
      : [
          { from: 'bot', text: `${greeting()}! 👋 Welcome to aiBuildCV.` },
          { from: 'bot', text: "I'm here to help. What's your name?" },
        ],
  );
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const show = () => {
      setTeaser(false);
      setOpen(true);
    };
    addEventListener('wms-expert-chat', show);
    // Say hello once per visitor, just after they arrive.
    const t = load(SEEN_KEY) ? 0 : window.setTimeout(() => setTeaser(true), 1200);
    // On a phone the hello bubble covers the page, so it tucks itself away after a few seconds (the chat button stays).
    const phone = typeof matchMedia === 'function' && matchMedia('(max-width:560px)').matches;
    const hide = t && phone ? window.setTimeout(() => setTeaser(false), 9000) : 0;
    return () => {
      removeEventListener('wms-expert-chat', show);
      clearTimeout(t);
      clearTimeout(hide);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    save(SEEN_KEY, '1');
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' });
    if (step === 'name') input.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [open, msgs, step]);

  const say = (...m: Msg[]) => setMsgs((prev) => [...prev, ...m]);

  // Chime when the bot speaks: the hello bubble, opening the chat, and each reply.
  const lastFrom = msgs[msgs.length - 1]?.from;
  useEffect(() => {
    if (teaser) chime();
  }, [teaser]);
  useEffect(() => {
    if (open && lastFrom === 'bot') chime();
  }, [open, msgs.length, lastFrom]);

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    const n = draft.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!n) return;
    setName(n);
    save(NAME_KEY, n);
    setDraft('');
    say({ from: 'me', text: n }, { from: 'bot', text: offerText(n) });
    setStep('offer');
  };

  const yes = () => {
    say(
      { from: 'me', text: 'Yes, please' },
      { from: 'bot', text: `Great choice, ${name}! I'm opening WhatsApp with your request ready to send. An expert will reply there to get started.` },
    );
    setStep('yes');
    window.open(whatsappLink(name), '_blank', 'noopener');
  };

  const no = () => {
    say(
      { from: 'me', text: 'I can write my own' },
      { from: 'bot', text: `No problem, ${name}! Our builder walks you through each section, with live ATS checks as you type. If you change your mind, I'm right here.` },
    );
    setStep('no');
  };

  const dismissTeaser = () => {
    setTeaser(false);
    save(SEEN_KEY, '1');
  };

  return (
    <div className="xchat">
      {open && (
        <section className="xchat-panel" role="dialog" aria-label="Chat with aiBuildCV">
          <header className="xchat-head">
            <span className="xchat-avatar" aria-hidden="true">w</span>
            <div>
              <strong>aiBuildCV</strong>
              <small>Expert resume writing</small>
            </div>
            <button type="button" className="xchat-x" aria-label="Close chat" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>
          <div className="xchat-log" ref={log} aria-live="polite">
            {msgs.map((m, i) => (
              <p key={i} className={`xchat-msg ${m.from}`}>
                {m.text}
              </p>
            ))}
          </div>
          <footer className="xchat-foot">
            {step === 'name' && (
              <form onSubmit={submitName} className="xchat-form">
                <input
                  ref={input}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type your name"
                  aria-label="Your name"
                  autoComplete="given-name"
                  maxLength={40}
                />
                <button type="submit" className="btn primary small" disabled={!draft.trim()}>
                  Send
                </button>
              </form>
            )}
            {step === 'offer' && (
              <div className="xchat-choices">
                <button type="button" className="btn primary" onClick={yes}>
                  Yes
                </button>
                <button type="button" className="btn" onClick={no}>
                  I can write my own
                </button>
              </div>
            )}
            {step === 'yes' && (
              <div className="xchat-choices">
                <a className="btn primary" href={whatsappLink(name)} target="_blank" rel="noopener noreferrer">
                  Open WhatsApp
                </a>
                <button type="button" className="btn" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
            )}
            {step === 'no' && (
              <div className="xchat-choices">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    setOpen(false);
                    navigate('/new');
                  }}
                >
                  Start building
                </button>
                <button type="button" className="btn" onClick={() => setStep('offer')}>
                  Actually, get an expert
                </button>
              </div>
            )}
          </footer>
        </section>
      )}

      {teaser && !open && (
        <div className="xchat-teaser">
          <button type="button" className="xchat-teaser-body" onClick={openExpertChat}>
            {greeting()}! 👋 Want an expert to write your resume?
          </button>
          <button type="button" className="xchat-x" aria-label="Dismiss" onClick={dismissTeaser}>
            ×
          </button>
        </div>
      )}

      <button
        type="button"
        className="xchat-fab"
        aria-label={open ? 'Close chat' : 'Open chat'}
        aria-expanded={open}
        onClick={() => {
          setTeaser(false);
          setOpen((o) => !o);
        }}
      >
        {open ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5Z" />
            <path d="M8.5 9.5h7M8.5 12.5h4" />
          </svg>
        )}
      </button>
    </div>
  );
}

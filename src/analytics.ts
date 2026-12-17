import { accessToken } from './cloud';
import { fetchConfig } from './payments';

/**
 * First-party drop-off analytics. Small events (page views, editor steps,
 * Download clicks, checkout opened or closed, why someone did not pay) go
 * straight into this site's own Supabase through the track_events function,
 * in batches. Nothing is sent to a third party and no resume content is sent.
 *
 * Each browser gets a random id, so a visitor is counted before they sign in;
 * once they are signed in, events also carry their account.
 */

export type EventName =
  | 'page_view'
  | 'signin_start'
  | 'signed_in'
  | 'doc_created'
  | 'editor_open'
  | 'step_view'
  | 'resume_edited'
  | 'resume_complete'
  | 'ai_used'
  | 'copy_text'
  | 'example_pick'
  | 'review_ask'
  | 'review_sent'
  | 'download_click'
  | 'signin_gate'
  | 'checkout_open'
  | 'pay_start'
  | 'pay_dismiss'
  | 'pay_failed'
  | 'pay_error'
  | 'paid'
  | 'upi_claim'
  | 'checkout_close'
  | 'exit_reason'
  | 'pdf_download'
  | 'open_in_browser'
  | 'checkout_preview'
  | 'market_chosen'
  | 'ats_check_upload'
  | 'ats_check_view'
  | 'ats_check_unlock'
  | 'ats_check_failed'
  | 'ats_check_edit'
  | 'ats_panel_open'
  | 'ats_fix_click'
  | 'ats_jd_added'
  | 'design_switch_back';

type Props = Record<string, string | number | boolean | null | undefined>;

interface Queued {
  n: EventName;
  t: number;
  p: string;
  d?: string;
  x?: Props;
}

const AID_KEY = 'wms.aid';
const SRC_KEY = 'wms.src';
const SID_KEY = 'wms.sid';

const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 3) | 8).toString(16);
      });

function stored(storage: () => Storage, key: string, make: () => string): string {
  try {
    const s = storage();
    let v = s.getItem(key);
    if (!v) s.setItem(key, (v = make()));
    return v;
  } catch {
    return make();
  }
}

/**
 * A resume carried from an in-app browser into Chrome (/carry?a=…&s=…) keeps the same visitor
 * id and source, so the journey stays one person in /admin.
 */
function adoptCarried() {
  try {
    if (location.pathname !== '/carry') return;
    const q = new URLSearchParams(location.search);
    const a = q.get('a') ?? '';
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a)) localStorage.setItem(AID_KEY, a);
    const s = q.get('s');
    if (s && /^[a-z0-9._-]{1,40}$/i.test(s)) localStorage.setItem(SRC_KEY, s);
  } catch {
    /* ignore */
  }
}

if (typeof window !== 'undefined') adoptCarried();

/** This browser's visitor id and first source, to hand over when the visitor moves to another browser. */
export function visitorIds(): { a: string; s: string } {
  return { a: getIds().anon, s: firstSource() };
}

/** The visitor's chosen job market ('in' or 'ae'), read straight from storage (market.ts imports this file). */
function chosenMarket(): string | null {
  try {
    const v = localStorage.getItem('wms.market');
    return v === 'in' || v === 'ae' ? v : null;
  } catch {
    return null;
  }
}

let ids: { anon: string; session: string } | null = null;
const getIds = () =>
  (ids ??= {
    anon: stored(() => localStorage, AID_KEY, uuid),
    session: stored(() => sessionStorage, SID_KEY, uuid),
  });

/** Where this visitor first came from (kept from the first visit): utm_source, else the referring site. */
function firstSource(): string {
  return stored(
    () => localStorage,
    SRC_KEY,
    () => {
      const q = new URLSearchParams(location.search);
      const utm = q.get('utm_source') || q.get('ref');
      if (utm) return utm.toLowerCase().slice(0, 40);
      try {
        const host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : '';
        if (!host || host === location.hostname) return 'direct';
        if (/(^|\.)google\./.test(host)) return 'google';
        if (/(^|\.)(facebook|fb)\.|instagram\./.test(host)) return 'meta';
        if (/linkedin\.|lnkd\.in/.test(host)) return 'linkedin';
        if (/whatsapp\.|wa\.me/.test(host)) return 'whatsapp';
        return host.slice(0, 40);
      } catch {
        return 'direct';
      }
    },
  );
}

function device(): 'mobile' | 'tablet' | 'desktop' {
  const w = Math.min(screen.width || innerWidth, innerWidth || screen.width);
  const touch = matchMedia?.('(pointer: coarse)').matches;
  if (w < 640) return 'mobile';
  if (touch && w < 1100) return 'tablet';
  return 'desktop';
}

const queue: Queued[] = [];
let timer: number | undefined;
let lastToken: string | null = null;
let disabled = false;

/** Record one event. Cheap and never throws; events are sent in batches a few seconds later. */
export function track(name: EventName, props?: Props, docId?: string) {
  if (disabled || typeof window === 'undefined') return;
  try {
    const mk = chosenMarket();
    const all = mk ? { mk, ...props } : props;
    const x = all ? Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) : undefined;
    queue.push({ n: name, t: Date.now(), p: location.pathname, ...(docId ? { d: docId } : {}), ...(x && Object.keys(x).length ? { x } : {}) });
    if (queue.length > 200) queue.splice(0, queue.length - 200);
    // Lets recordings in Clarity be filtered by what happened (e.g. "checkout_close").
    if (name !== 'page_view') window.clarity?.('event', name);
    clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), queue.length >= 20 ? 0 : 3000);
  } catch {
    /* analytics must never break the app */
  }
}

/** Crawlers and automated browsers: never counted as visitors. */
const isBot = () =>
  navigator.webdriver === true || /bot|crawl|spider|slurp|facebookexternalhit|meta-externalagent|headless|lighthouse|preview/i.test(navigator.userAgent);

let pendingView: (() => void) | null = null;

/**
 * A page view, with where the visitor first came from. Ad apps (Instagram, Facebook,
 * TikTok) can load the landing page in the background before anyone taps the ad, so a
 * view only counts once the page is actually on screen.
 */
export function trackPage() {
  if (typeof document === 'undefined' || isBot()) return;
  if (pendingView) removeEventListener('visibilitychange', pendingView);
  pendingView = null;
  const path = location.pathname;
  const send = () => {
    track('page_view', { src: firstSource() });
    void startClarity();
  };
  if (document.visibilityState === 'visible') return send();
  pendingView = () => {
    if (document.visibilityState !== 'visible') return;
    removeEventListener('visibilitychange', pendingView!);
    pendingView = null;
    if (location.pathname === path) send();
  };
  addEventListener('visibilitychange', pendingView);
}

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
  }
}

let clarityStarted = false;

/**
 * Microsoft Clarity (free heatmaps and session recordings), only when the
 * server has CLARITY_PROJECT_ID set. All page text is masked before it loads,
 * so recordings show clicks, scrolling and layout but never what people typed
 * or what their resume says. The admin area is never recorded.
 */
async function startClarity() {
  if (clarityStarted || location.pathname.startsWith('/admin')) return;
  const cfg = await fetchConfig().catch(() => null);
  const id = cfg?.clarity;
  if (!id || clarityStarted) return;
  clarityStarted = true;
  document.documentElement.setAttribute('data-clarity-mask', 'true');
  document.body.setAttribute('data-clarity-mask', 'true');
  const w = window as Window & { clarity?: ((...a: unknown[]) => void) & { q?: unknown[][] } };
  w.clarity ??= Object.assign((...a: unknown[]) => void (w.clarity!.q ??= []).push(a), { q: [] as unknown[][] });
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(id);
  document.head.appendChild(s);
  // The same random id as our own events, so a recording can be found from an admin journey. Never the email.
  w.clarity('identify', getIds().anon);
}

/** This browser's random visitor id (shown in admin journeys and used in Clarity). */
export const visitorId = () => getIds().anon;

/** The page has been on screen at least once. Until then it may only be an ad app's preload: send nothing. */
let seen = typeof document === 'undefined' || document.visibilityState === 'visible';

async function flush(leaving = false) {
  if (!queue.length) return;
  if (!seen) {
    if (document.visibilityState !== 'visible') return;
    seen = true;
  }
  const cfg = await fetchConfig().catch(() => null);
  if (!cfg?.auth) {
    // Sign-in (and so Supabase) is off, as in local development: nothing to send to.
    disabled = true;
    queue.length = 0;
    return;
  }
  if (!leaving) lastToken = await accessToken().catch(() => null);
  const batch = queue.splice(0, 50);
  const { anon, session } = getIds();
  try {
    await fetch(`${cfg.auth.url}/rest/v1/rpc/track_events`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: cfg.auth.anonKey,
        authorization: `Bearer ${lastToken || cfg.auth.anonKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_anon: anon, p_session: session, p_device: device(), p_events: batch }),
    });
  } catch {
    /* offline or blocked: drop the batch rather than retry forever */
  }
  if (queue.length) timer = window.setTimeout(() => void flush(), 500);
}

if (typeof window !== 'undefined') {
  // Send what is left when the tab is hidden or closed.
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush(true);
    else if (!seen && queue.length) void flush();
  });
  addEventListener('pagehide', () => void flush(true));
}

/*
 * The "what stopped you?" question in the checkout is asked at most once per
 * document, and at most once a week in this browser.
 */
const ASKED_KEY = 'wms.asked';
export function shouldAskWhy(docId: string): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(ASKED_KEY) || '{}') as { at?: number; docs?: string[] };
    if (v.docs?.includes(docId)) return false;
    return !v.at || Date.now() - v.at > 7 * 86_400_000;
  } catch {
    return true;
  }
}
export function markAsked(docId: string) {
  try {
    const v = JSON.parse(localStorage.getItem(ASKED_KEY) || '{}') as { docs?: string[] };
    localStorage.setItem(ASKED_KEY, JSON.stringify({ at: Date.now(), docs: [...(v.docs ?? []), docId].slice(-50) }));
  } catch {
    /* ignore */
  }
}

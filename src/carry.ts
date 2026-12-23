/*
 * Instagram and Facebook open ad links in their own in-app browser, where Google
 * refuses to sign anyone in. A resume built there lives only in that browser, so
 * "Open in Chrome" carries it along inside the link (/carry?d=…), compressed.
 */
import { visitorIds } from './analytics';
import { createDoc, type ResumeDoc } from './docs';
import { NO_PASSPORT, normalizeResume, type Resume } from './shared/resume';
import { saveCheck, type CheckRecord } from './checks';

export type InApp = 'instagram' | 'facebook' | 'other';

/** Which in-app browser this is, or null in a normal browser. */
export function inAppBrowser(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): InApp | null {
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger/i.test(ua)) return 'facebook';
  if (/\bLine\/|Snapchat|LinkedInApp|Threads|; wv\)/i.test(ua)) return 'other';
  return null;
}

export const isAndroid = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) => /Android/i.test(ua);

/** A link that opens `url` in Chrome on Android, falling back to the same page if Chrome is missing. */
export function chromeIntent(url: string): string {
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

/** Links longer than this drop the photo, so they still open everywhere. */
const MAX_LINK = 60_000;

const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(bytes as BodyInit).body!.pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

async function pack(payload: { t: string; r: Resume; c?: Omit<CheckRecord, 'data' | 'title'> }): Promise<string> {
  return b64url(await pipe(new TextEncoder().encode(JSON.stringify(payload)), new CompressionStream('deflate-raw')));
}

/**
 * The full https link that reopens this resume in another browser. `buy` opens the checkout there.
 * Passport details never go into it: links end up in browser history, server logs and chats.
 */
export async function carryLink(doc: { title: string; data: Resume }, buy = false, check?: CheckRecord): Promise<{ url: string; photoDropped: boolean }> {
  const { a, s } = visitorIds();
  const base = `${location.origin}/carry?a=${a}&s=${encodeURIComponent(s)}${buy ? '&buy=1' : ''}&d=`;
  const c = check ? { id: check.id, createdAt: check.createdAt, fileName: check.fileName, jd: check.jd, report: check.report } : undefined;
  const data: Resume = { ...doc.data, contact: { ...doc.data.contact, ...NO_PASSPORT } };
  let d = await pack({ t: doc.title, r: data, c });
  let photoDropped = false;
  if (base.length + d.length > MAX_LINK && data.photo) {
    d = await pack({ t: doc.title, r: { ...data, photo: '' }, c });
    photoDropped = true;
  }
  return { url: base + d, photoDropped };
}

/** Read a carried resume and save it as a new document here. */
export async function takeCarried(d: string): Promise<ResumeDoc | null> {
  const x = await unpack(d);
  return x && !x.check ? createDoc({ data: x.data, title: x.title, via: 'carry' }) : null;
}

/**
 * Read a carried link: a resume, or an ATS score check (kept as a check, not a
 * document, until it is paid for).
 */
export async function unpack(d: string): Promise<{ title: string; data: Resume; check: CheckRecord | null } | null> {
  if (!d) return null;
  const json = new TextDecoder().decode(await pipe(unb64url(d), new DecompressionStream('deflate-raw')));
  const x = JSON.parse(json) as { t?: unknown; r?: unknown; c?: any };
  if (!x || typeof x !== 'object' || !x.r) return null;
  const title = typeof x.t === 'string' && x.t.trim() ? x.t.slice(0, 80) : 'My Resume';
  const data = normalizeResume(x.r);
  const c = x.c;
  const check =
    c && typeof c.id === 'string' && /^[0-9a-f-]{36}$/i.test(c.id) && c.report && typeof c.report.score === 'number'
      ? saveCheck({ id: c.id, title, data, createdAt: String(c.createdAt ?? new Date().toISOString()), fileName: String(c.fileName ?? ''), jd: String(c.jd ?? ''), report: c.report })
      : null;
  return { title, data, check };
}

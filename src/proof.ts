import { accessToken } from './cloud';
import { fetchConfig } from './payments';

/** Public landing-page proof: the "resumes finished" count and approved customer reviews. */

export interface Testimonial {
  rating: number;
  body: string;
  name: string | null;
  role: string | null;
  city: string | null;
}

async function call<T>(fn: string, args: Record<string, unknown> = {}, signedIn = false): Promise<T | null> {
  try {
    const cfg = await fetchConfig();
    if (!cfg.auth) return null;
    const token = signedIn ? await accessToken() : null;
    if (signedIn && !token) return null;
    const res = await fetch(`${cfg.auth.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: cfg.auth.anonKey, authorization: `Bearer ${token ?? cfg.auth.anonKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!res.ok) return null;
    const text = await res.text();
    // A function that returns nothing answers 204 with no body: that is still a success.
    return (text ? JSON.parse(text) : {}) as T;
  } catch {
    return null;
  }
}

let stats: Promise<{ resumes: number } | null> | null = null;
export const fetchStats = () => (stats ??= call<{ resumes: number }>('public_stats'));

let reviews: Promise<Testimonial[]> | null = null;
export const fetchTestimonials = () => (reviews ??= call<Testimonial[]>('public_testimonials').then((r) => (Array.isArray(r) ? r : [])));

/** "1,250+": rounded down, so the number never overstates. Below 100 it is not shown at all. */
export function roundCount(n: number): string | null {
  if (!Number.isFinite(n) || n < 100) return null;
  const step = n < 1000 ? 50 : n < 10000 ? 250 : 1000;
  return `${(Math.floor(n / step) * step).toLocaleString('en-IN')}+`;
}

export async function submitTestimonial(t: {
  docId: string;
  rating: number;
  body: string;
  firstName: string;
  role: string;
  city: string;
  consent: boolean;
}): Promise<boolean> {
  const r = await call<unknown>(
    'submit_testimonial',
    { p_doc: t.docId, p_rating: t.rating, p_body: t.body, p_first_name: t.firstName, p_role: t.role, p_city: t.city, p_consent: t.consent },
    true,
  );
  return r !== null;
}

const ASKED = 'wms.reviewAsked';
/** Ask for a review once per resume, after its first successful download. */
export function shouldAskReview(docId: string): boolean {
  try {
    const done = JSON.parse(localStorage.getItem(ASKED) || '[]') as string[];
    return !done.includes(docId);
  } catch {
    return false;
  }
}
export function markReviewAsked(docId: string) {
  try {
    const done = JSON.parse(localStorage.getItem(ASKED) || '[]') as string[];
    localStorage.setItem(ASKED, JSON.stringify([...done, docId].slice(-50)));
  } catch {
    /* ignore */
  }
}

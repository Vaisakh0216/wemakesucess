import { accessToken } from '../cloud';
import { fetchConfig } from '../payments';

/**
 * Super admin data. Every call goes straight to a Supabase SQL function with the
 * admin's own sign-in; the function checks the account is in public.admins, so
 * there is no admin server code and no extra secret key.
 */

export class NotAdminError extends Error {}

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const cfg = await fetchConfig();
  if (!cfg.auth) throw new Error('Sign-in is not switched on for this site.');
  const token = await accessToken();
  if (!token) throw new NotAdminError('Please sign in.');
  const res = await fetch(`${cfg.auth.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: cfg.auth.anonKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = String(body?.message ?? '');
    if (msg === 'not_admin' || body?.code === '42501') throw new NotAdminError('This account is not a super admin.');
    if (body?.code === 'PGRST202' || res.status === 404)
      throw new Error('The admin tables are not set up yet. Run supabase/schema.sql in Supabase → SQL Editor.');
    throw new Error(msg || `Request failed (${res.status}).`);
  }
  return body as T;
}

export interface Daily {
  day: string;
  signups: number;
  documents: number;
  payments: number;
  revenue_paise: number;
  ai: number;
}

export interface Overview {
  generated_at: string;
  days: number;
  users: { total: number; new_today: number; new_period: number; active_7d: number; active_30d: number; with_docs: number; paying: number };
  documents: { resumes: number; covers: number; unlocked: number; deleted: number; created_period: number; edited_7d: number };
  payments: {
    verified_paise: number;
    pending_paise: number;
    pending_count: number;
    rejected_count: number;
    period_paise: number;
    count: number;
    resumes: number;
    covers: number;
  };
  ai: { today: number; period: number; all_time: number; users_period: number };
  templates: { template: string; count: number }[];
  daily: Daily[];
  top_ai_users: { email: string; count: number }[];
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  provider: string;
  created_at: string;
  last_sign_in_at: string | null;
  resumes: number;
  covers: number;
  paid_paise: number;
  payments: number;
  ai_30d: number;
  ai_total: number;
  is_admin: boolean;
  /** Phone numbers from their resumes and cover letters, most recently edited first. */
  /** undefined until supabase/schema.sql has been run again. */
  phones?: string[] | null;
  total: number;
}

export type PaymentStatus = 'pending' | 'verified' | 'rejected';

export interface AdminPayment {
  id: number;
  created_at: string;
  reviewed_at: string | null;
  status: PaymentStatus;
  method: 'upi' | 'razorpay';
  reference: string;
  product: 'resume' | 'cover';
  amount_paise: number;
  doc_id: string;
  doc_title: string | null;
  email: string | null;
  payer_name: string | null;
  payer_email: string | null;
  uses: number;
  total: number;
}

export interface AdminDocument {
  id: string;
  kind: 'resume' | 'cover';
  title: string;
  template: string;
  email: string | null;
  paid: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  total: number;
}

export interface Split {
  key: string;
  people: number;
  editor: number;
  download: number;
  paid: number;
}

export interface Funnel {
  generated_at: string;
  days: number;
  events: number;
  /** People who got at least as far as each step, 0 (visited) to 9 (paid). */
  steps: number[];
  last_action: { name: string; people: number }[];
  reasons: { reason: string; people: number }[];
  comments: { at: string; reason: string; text: string }[];
  checkout: Record<string, { events: number; people: number }>;
  failures: { reason: string; count: number }[];
  editor_steps: { step: string; people: number }[];
  copied_unpaid: number;
  devices: Split[];
  sources: Split[];
  daily: { day: string; steps: number[] }[];
}

export interface JourneyEvent {
  name: string;
  at: string;
  path: string | null;
  props: Record<string, unknown>;
}

export interface Journey {
  /** The person's most recent visitor id (browser). */
  anon_id: string;
  /** How many browsers this person used; one row covers them all once they signed in. */
  browsers?: number;
  email: string | null;
  device: string | null;
  source: string;
  first_at: string;
  last_at: string;
  furthest: number;
  count: number;
  total: number;
  events: JourneyEvent[];
}

export type MarketKey = 'ae' | 'in' | 'none';

export interface MarketStats {
  key: MarketKey;
  /** People who got at least as far as each funnel step, 0 (visited) to 9 (paid). */
  steps: number[];
  resumes: number;
  resumes_period: number;
  finished_period: number;
  unlocked: number;
  payments: number;
  revenue_paise: number;
  devices: { key: string; people: number }[];
  sources: Split[];
}

export interface Markets {
  generated_at: string;
  days: number;
  markets: MarketStats[];
  chosen: { market: 'in' | 'ae'; via: string; people: number }[];
  daily: { day: string; ae_visitors: number; in_visitors: number; ae_resumes: number; in_resumes: number }[];
  recent_ae: {
    id: string;
    title: string;
    email: string | null;
    phones: string[] | null;
    name: string | null;
    nationality: string | null;
    visa: string | null;
    created_at: string;
    updated_at: string;
    paid: boolean;
    finished: boolean;
  }[];
}

export interface AtsStats {
  generated_at: string;
  days: number;
  /** Distinct visitors at each step of the checker. */
  funnel: {
    visited: number;
    tried: number;
    uploaded: number;
    viewed: number;
    unlock: number;
    gate: number;
    price: number;
    pay_start: number;
    paid: number;
    edited: number;
    downloaded: number;
  };
  uploads: number;
  failed: number;
  failures: { reason: string; count: number }[];
  with_jd: number;
  from_home: number;
  avg_score: number | null;
  avg_issues: number | null;
  scores: { band: string; count: number }[];
  types: { key: string; count: number }[];
  payments: number;
  revenue_paise: number;
  dismissed: number;
  pay_failed: number;
  reasons: { reason: string; people: number }[];
  devices: { key: string; people: number }[];
  editor: {
    opened_report: number;
    opens: number;
    editor_people: number;
    jd_added: number;
    fix_clicks: number;
    avg_open_score: number | null;
    avg_download_score: number | null;
    fix_sections: { key: string; count: number }[];
  };
  daily: { day: string; uploads: number; paid: number }[];
}

export type JourneyFilter = 'checkout' | 'editor' | 'paid' | '';

export const adminApi = {
  funnel: (days: number) => rpc<Funnel>('admin_funnel', { p_days: days }),
  journeys: (days: number, filter: JourneyFilter, offset: number, limit = 30) =>
    rpc<Journey[]>('admin_journeys', { p_days: days, p_filter: filter, p_limit: limit, p_offset: offset }),
  ats: (days: number) => rpc<AtsStats>('admin_ats', { p_days: days }),
  markets: (days: number) => rpc<Markets>('admin_markets', { p_days: days }),
  overview: (days: number) => rpc<Overview>('admin_overview', { p_days: days }),
  users: (search: string, offset: number, limit = 50) => rpc<AdminUser[]>('admin_users', { p_search: search, p_limit: limit, p_offset: offset }),
  payments: (status: PaymentStatus | '', offset: number, limit = 100) =>
    rpc<AdminPayment[]>('admin_payments', { p_status: status, p_limit: limit, p_offset: offset }),
  setPaymentStatus: (id: number, status: PaymentStatus) => rpc<null>('admin_set_payment_status', { p_id: id, p_status: status }),
  documents: (offset: number, limit = 50) => rpc<AdminDocument[]>('admin_documents', { p_limit: limit, p_offset: offset }),
  reviews: () => rpc<AdminReview[]>('admin_testimonials'),
  setReview: (id: number, status: ReviewStatus) => rpc<null>('admin_set_testimonial', { p_id: id, p_status: status }),
};

export type ReviewStatus = 'pending' | 'approved' | 'hidden';
export interface AdminReview {
  id: number;
  rating: number;
  body: string;
  name: string | null;
  role: string | null;
  city: string | null;
  consent: boolean;
  status: ReviewStatus;
  created_at: string;
  email: string | null;
}

export interface SyncResult {
  scanned: number;
  paid: number;
  skipped: number;
  orders: {
    order: string;
    at: string | null;
    product: 'resume' | 'cover';
    rupees: number;
    added: boolean;
    doc: 'missing' | 'unlocked' | 'fixed' | 'not_signed_in';
    error?: string;
  }[];
  auto: { ok: boolean; problem?: string; detail?: string; webhook: boolean };
}

const SYNC_ERRORS: Record<string, string> = {
  payments_not_configured: 'Razorpay keys are not set on the server.',
  sign_in_not_configured: 'Sign-in is not switched on for this site.',
  sign_in_required: 'Please sign in again.',
  not_admin: 'This account is not a super admin.',
  razorpay_unreachable: 'Could not reach Razorpay. Check the Razorpay keys in Vercel and try again.',
};

/** Pull every paid Razorpay order into the payments table (see /api/razorpay-sync). */
export async function syncRazorpay(): Promise<SyncResult> {
  const token = await accessToken();
  if (!token) throw new NotAdminError('Please sign in.');
  const res = await fetch('/api/razorpay-sync', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(SYNC_ERRORS[String(body?.error)] ?? `Sync failed (${res.status}).`);
  return body as SyncResult;
}

/**
 * A wa.me link for a phone number, or null if it is not a usable number. Numbers typed without a country
 * code are read as Indian mobiles (6–9…, 10 digits) or UAE mobiles (05… or 5…, 9–10 digits).
 */
export function whatsappLink(phone: string): string | null {
  let d = phone.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (!phone.trim().startsWith('+')) {
    if (/^0[6-9]\d{9}$/.test(d)) d = '91' + d.slice(1);
    else if (/^[6-9]\d{9}$/.test(d)) d = '91' + d;
    else if (/^05\d{8}$/.test(d)) d = '971' + d.slice(1);
    else if (/^5\d{8}$/.test(d)) d = '971' + d;
  }
  return d.length >= 11 && d.length <= 15 ? `https://wa.me/${d}` : null;
}

/** ₹ from paise, Indian digit grouping, no decimals unless needed. */
export const rupees = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: paise % 100 ? 2 : 0 });

export const num = (n: number) => n.toLocaleString('en-IN');

export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

export const day = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** A CSV file from rows, for the payments export. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // keep spreadsheet apps from running it as a formula
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}

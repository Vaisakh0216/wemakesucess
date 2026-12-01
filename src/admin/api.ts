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
  anon_id: string;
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

export type JourneyFilter = 'checkout' | 'editor' | 'paid' | '';

export const adminApi = {
  funnel: (days: number) => rpc<Funnel>('admin_funnel', { p_days: days }),
  journeys: (days: number, filter: JourneyFilter, offset: number, limit = 30) =>
    rpc<Journey[]>('admin_journeys', { p_days: days, p_filter: filter, p_limit: limit, p_offset: offset }),
  overview: (days: number) => rpc<Overview>('admin_overview', { p_days: days }),
  users: (search: string, offset: number, limit = 50) => rpc<AdminUser[]>('admin_users', { p_search: search, p_limit: limit, p_offset: offset }),
  payments: (status: PaymentStatus | '', offset: number, limit = 100) =>
    rpc<AdminPayment[]>('admin_payments', { p_status: status, p_limit: limit, p_offset: offset }),
  setPaymentStatus: (id: number, status: PaymentStatus) => rpc<null>('admin_set_payment_status', { p_id: id, p_status: status }),
  documents: (offset: number, limit = 50) => rpc<AdminDocument[]>('admin_documents', { p_limit: limit, p_offset: offset }),
};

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

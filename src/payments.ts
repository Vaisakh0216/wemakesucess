import { TEMPLATES, type Resume } from './shared/resume';

/** A design's display name, e.g. "Modern". */
export const templateName = (id: string) => TEMPLATES.find((t) => t.id === id)?.name ?? id;
import { fileName } from './shared/render';
import { printCover, printResume } from './download';
import { coverFileName, type CoverLetter } from './shared/cover';

export interface ServerConfig {
  payments: boolean;
  testMode: boolean;
  amount: number;
  serverPdf: boolean;
  /** Cover letter price in paise. */
  coverAmount?: number;
  /** "Generate with AI" is available (needs sign-in). */
  ai?: boolean;
  /** Supabase settings when sign-in is switched on. */
  auth?: { url: string; anonKey: string } | null;
  /** Pay by UPI QR code to this UPI ID. Only used when Razorpay keys are not set. */
  upi?: { id: string; name: string } | null;
  /** Microsoft Clarity project id, when heatmaps and recordings are switched on. */
  clarity?: string | null;
}

/** Saved proof of purchase for one resume. */
export interface Unlock {
  rid: string;
  orderId: string;
  /** Signed by the server. Absent for demo-mode unlocks. */
  token?: string;
  demo?: boolean;
  /** Paid by UPI QR; orderId is "upi_" + the 12-digit UPI reference. */
  upi?: boolean;
  /** Free download for a super admin account. Kept in memory only, never saved as a purchase. */
  admin?: boolean;
  /**
   * The resume design (template id) this purchase covers. Each design is its own ₹299
   * download. Absent on admin unlocks (any design) and on cover letters. Purchases made
   * before designs were sold separately get the design the resume had when first seen.
   */
  tpl?: string;
  /** Further purchases for the same document, one per extra design bought. */
  more?: Unlock[];
}

/** The unlock counts as paid on this server. Demo unlocks stop counting once any real payment method is on. */
export const isPaid = (u: Unlock | null, cfg: ServerConfig | null): Unlock | null =>
  u && (!u.demo || (cfg?.payments === false && !cfg.upi)) ? u : null;

const UNLOCKS_KEY = 'wms.unlocks.v1';
const LEGACY_UNLOCK_KEY = 'wms.unlock.v1';

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
};

/** Unlocks for every document in this browser, keyed by resume id. */
function allUnlocks(): Record<string, Unlock> {
  try {
    const map = JSON.parse(get(UNLOCKS_KEY) || '{}') as Record<string, Unlock>;
    const legacy = JSON.parse(get(LEGACY_UNLOCK_KEY) || 'null') as Unlock | null;
    if (legacy?.rid && !map[legacy.rid]) map[legacy.rid] = legacy;
    return map;
  } catch {
    return {};
  }
}

/** The first purchase saved for a document (any design). Use unlockFor to check a specific design. */
export const loadUnlock = (rid: string): Unlock | null => {
  const u = allUnlocks()[rid];
  return u ? strip(u) : null;
};

const strip = ({ more: _more, ...u }: Unlock): Unlock => u;

/** Every purchase saved for a document, one per design bought. */
export function purchasesFor(rid: string): Unlock[] {
  const u = allUnlocks()[rid];
  return u ? [strip(u), ...(u.more ?? []).map(strip)] : [];
}

/** Stored form: the first purchase, with the rest under `more`. */
const pack = (list: Unlock[]): Unlock | null => (list.length ? { ...list[0], ...(list.length > 1 ? { more: list.slice(1) } : {}) } : null);

/**
 * Add purchases to a document, keeping the ones already saved. The same order is kept
 * once; when both copies exist, the one that knows its design and has a token wins.
 */
function merge(list: Unlock[], add: Unlock[]): Unlock[] {
  const out = [...list];
  for (const u of add) {
    const i = out.findIndex((x) => x.orderId === u.orderId);
    if (i < 0) out.push(u);
    else out[i] = { ...out[i], ...u, tpl: u.tpl ?? out[i].tpl, token: u.token ?? out[i].token };
  }
  return out;
}

/** The purchase that covers this design of the resume, if any. Admin and cover-letter unlocks cover everything. */
export function unlockFor(rid: string, template: string): Unlock | null {
  return purchasesFor(rid).find((u) => !u.tpl || u.tpl === template) ?? null;
}

/** Designs already bought for this resume. */
export const paidTemplates = (rid: string): string[] => purchasesFor(rid).flatMap((u) => (u.tpl ? [u.tpl] : []));

/**
 * Purchases made before each design was sold separately name no design. They cover the
 * design the resume has when this first sees them; after that, other designs are paid.
 * Returns true when something changed (and was saved).
 */
export function bindLegacyPurchases(rid: string, template: string): boolean {
  const list = purchasesFor(rid);
  if (!list.some((u) => !u.tpl && !u.admin)) return false;
  const bound = list.map((u) => (u.tpl || u.admin ? u : { ...u, tpl: template }));
  writeUnlock(rid, bound);
  return true;
}

function writeUnlock(rid: string, list: Unlock[]) {
  const map = allUnlocks();
  const packed = pack(list);
  if (packed) map[rid] = { ...packed, rid };
  else delete map[rid];
  put(UNLOCKS_KEY, JSON.stringify(map));
  try {
    localStorage.removeItem(LEGACY_UNLOCK_KEY);
  } catch {
    /* ignore */
  }
  if (typeof dispatchEvent === 'function') dispatchEvent(new Event(UNLOCK_EVENT));
}

/** Save a purchase (or, from the account, a document's stored purchases) without dropping others. */
export function saveUnlock(u: Unlock) {
  const add = [strip(u), ...(u.more ?? []).map(strip)].map((x) => ({ ...x, rid: u.rid }));
  writeUnlock(u.rid, merge(purchasesFor(u.rid), add));
}

/** Fired after a purchase is saved, so cloud sync can copy it to the account. */
export const UNLOCK_EVENT = 'wms:unlock';

export function clearUnlocks() {
  put(UNLOCKS_KEY, '{}');
  try {
    localStorage.removeItem(LEGACY_UNLOCK_KEY);
  } catch {
    /* ignore */
  }
}

let configPromise: Promise<ServerConfig> | null = null;

/** Server settings, fetched once per page load. */
export function fetchConfig(): Promise<ServerConfig> {
  return (configPromise ??= loadConfig());
}

async function loadConfig(): Promise<ServerConfig> {
  try {
    const res = await fetch('/api/config');
    if (res.ok && res.headers.get('content-type')?.includes('json')) return await res.json();
  } catch {
    /* static hosting or offline: fall through to demo mode */
  }
  return { payments: false, testMode: true, amount: 29900, serverPdf: false, auth: null };
}

async function post<T>(path: string, body: unknown, token?: string | null): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
  return data as T;
}

let razorpayScript: Promise<void> | null = null;
function loadRazorpay(): Promise<void> {
  razorpayScript ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => {
      razorpayScript = null;
      reject(new Error('Could not load Razorpay. Check your connection and try again.'));
    };
    document.head.appendChild(s);
  });
  return razorpayScript;
}

interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(ev: string, fn: (r: any) => void): void };
  }
}

/**
 * Real checkout: server creates the order, Razorpay collects the payment, server
 * verifies the signature and returns an unlock token.
 * Resolves null if the user closes the checkout.
 */
export async function payWithRazorpay(
  rid: string,
  prefill: { name?: string; email?: string; contact?: string },
  product: 'resume' | 'cover' = 'resume',
  accessToken?: string | null,
  template?: string,
): Promise<Unlock | null> {
  const [order] = await Promise.all([
    post<{ orderId: string; amount: number; currency: string; keyId: string }>('/api/order', { rid, product, template }, accessToken).catch((e: Error) => {
      throw new Error(
        e.message === 'sign_in_required'
          ? 'Please sign in again, then pay. Nothing was charged.'
          : 'Could not start the payment. Please try again in a minute. Nothing was charged.',
      );
    }),
    loadRazorpay(),
  ]);
  const result = await new Promise<RazorpaySuccess | null>((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'aiBuildCV',
      description:
        product === 'cover'
          ? 'PDF download: one cover letter, unlimited downloads'
          : `PDF download: one resume${template ? ` in the ${templateName(template)} design` : ''}, unlimited downloads`,
      prefill,
      theme: { color: '#d1202f' },
      // UPI apps first: most buyers are on phones in India.
      config: {
        display: {
          blocks: { upi: { name: 'Pay with any UPI app', instruments: [{ method: 'upi' }] } },
          sequence: ['block.upi'],
          preferences: { show_default_blocks: true },
        },
      },
      handler: (r: RazorpaySuccess) => resolve(r),
      modal: { ondismiss: () => resolve(null) },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description || 'Payment failed')));
    rzp.open();
  });
  if (!result) return null;
  const { token, orderId, template: tpl } = await post<{ token: string; orderId: string; template?: string }>('/api/verify', { rid, ...result }, accessToken).catch(() => {
    throw new Error(
      `Your payment went through but we could not confirm it yet. Use "Restore your purchase" with order id ${result.razorpay_order_id}, or try again in a minute.`,
    );
  });
  const u: Unlock = { rid, orderId, token, ...(tpl ? { tpl } : {}) };
  saveUnlock(u);
  return u;
}

/**
 * Record a UPI QR payment by its 12-digit UPI reference and unlock the document.
 * The reference cannot be checked automatically; the server logs it for the owner to match.
 */
export async function claimUpi(
  rid: string,
  utr: string,
  product: 'resume' | 'cover',
  who: { name?: string; email?: string } = {},
  accessToken?: string | null,
  template?: string,
): Promise<Unlock> {
  const { orderId, token } = await post<{ orderId: string; token?: string }>('/api/upi', { rid, utr, product, template, ...who }, accessToken).catch(
    (e: Error) => {
      throw new Error(
        e.message === 'bad_utr'
          ? 'That does not look like a UPI reference. It is 12 digits.'
          : e.message === 'sign_in_required'
            ? 'Please sign in again, then enter your UPI reference. Your payment is safe.'
            : 'Could not unlock right now. Please try again in a minute; your payment is safe.',
      );
    },
  );
  const u: Unlock = { rid, orderId, upi: true, ...(token ? { token } : {}), ...(product === 'resume' && template ? { tpl: template } : {}) };
  saveUnlock(u);
  return u;
}

let notAdminFor: string | null = null;

/**
 * Super admins download free. The server checks the signed-in account is an admin
 * and returns a signed unlock; anyone else gets null and goes through checkout.
 * Not saved to the browser or the account, so it is never counted as a purchase.
 */
export async function adminUnlock(rid: string, product: 'resume' | 'cover', accessToken: string | null): Promise<Unlock | null> {
  if (!accessToken || notAdminFor === accessToken) return null;
  try {
    const { orderId, token } = await post<{ orderId: string; token?: string }>('/api/admin-unlock', { rid, product }, accessToken);
    return { rid, orderId, admin: true, ...(token ? { token } : {}) };
  } catch {
    // Not an admin (or the check failed): ask once per sign-in, then use the normal checkout.
    notAdminFor = accessToken;
    return null;
  }
}

/** Recover an unlock from a paid Razorpay order id (shown on the receipt). */
export async function restorePurchase(rid: string, orderId: string): Promise<Unlock> {
  const { token, template } = await post<{ token: string; template?: string }>('/api/restore', { rid, orderId });
  const u: Unlock = { rid, orderId, token, ...(template ? { tpl: template } : {}) };
  saveUnlock(u);
  return u;
}

/**
 * Download the PDF. Uses the server renderer when available, so the person gets a real
 * file named after them. Only when that is impossible (demo mode, server PDFs off, a
 * purchase without a signed token, or the renderer failing twice) does it fall back to
 * the browser's Save as PDF, and it says why so the reason shows in analytics.
 */
export type Printable = { kind: 'resume'; resume: Resume } | { kind: 'cover'; cover: CoverLetter };
export interface DownloadResult {
  how: 'file' | 'print';
  /** Why it printed instead of downloading a file. */
  why?: string;
}

export async function downloadPdf(
  doc: Resume | Printable,
  unlock: Unlock,
  cfg: ServerConfig,
  accessToken?: string | null,
): Promise<DownloadResult> {
  const d: Printable = 'kind' in doc ? doc : { kind: 'resume', resume: doc };
  // A UPI purchase saved before server PDFs were switched on has no signed token. Claiming the
  // same reference again is harmless (the server records it once) and returns a token.
  if (cfg.serverPdf && !unlock.token && unlock.upi && /^upi_\d{12}$/.test(unlock.orderId)) {
    unlock = await claimUpi(unlock.rid, unlock.orderId.slice(4), d.kind, {}, accessToken, unlock.tpl).catch(() => unlock);
  }
  if (cfg.payments && !unlock.token && !unlock.upi && !unlock.admin) throw new Error('Please complete the payment to download.');
  const name = d.kind === 'cover' ? coverFileName(d.cover) : fileName(d.resume);
  let why = !cfg.serverPdf ? 'server_pdf_off' : !unlock.token ? 'no_token' : '';
  if (!why) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch('/api/pdf', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ rid: unlock.rid, token: unlock.token, ...d }),
        });
        if (res.ok && res.headers.get('content-type')?.includes('pdf')) {
          saveBlob(await res.blob(), name);
          return { how: 'file' };
        }
        if (res.status === 402) {
          const err = ((await res.json().catch(() => ({}))) as { error?: string }).error;
          throw new Error(
            err === 'design_not_paid'
              ? 'This design is not paid yet. Switch back to the design you bought, or buy this one.'
              : 'This purchase could not be verified for this document.',
          );
        }
        why = `http_${res.status}`;
        if (res.status < 500 && res.status !== 408 && res.status !== 429) break;
      } catch (e) {
        if (e instanceof Error && /^This (purchase|design)/.test(e.message)) throw e;
        why = 'network';
      }
    }
  }
  if (d.kind === 'cover') printCover(d.cover);
  else printResume(d.resume);
  return { how: 'print', why };
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

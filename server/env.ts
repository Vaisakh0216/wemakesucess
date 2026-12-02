import { SHOW_COVER_LETTERS } from '../src/shared/features.js';

/** Server settings. Read from process.env on Vercel, from bindings on Cloudflare. */
export interface Env {
  /** Razorpay key id (public). Test keys start with rzp_test_. */
  RAZORPAY_KEY_ID?: string;
  /** Razorpay key secret. Set as an encrypted secret, never in code. */
  RAZORPAY_KEY_SECRET?: string;
  /**
   * Webhook secret you choose in Razorpay → Settings → Webhooks. Optional but
   * recommended: lets Razorpay tell the server about a payment even when the
   * customer's tab closes before checkout finishes.
   */
  RAZORPAY_WEBHOOK_SECRET?: string;
  /** Random secret (32+ chars) used to sign unlock tokens. */
  UNLOCK_SECRET?: string;
  /** Supabase project URL, for sign-in and cloud sync (public). */
  SUPABASE_URL?: string;
  /** Supabase anon key (public; row-level security protects the data). */
  SUPABASE_ANON_KEY?: string;
  /**
   * Optional Supabase service-role key. Secret. Only used to record verified
   * Razorpay payments in the payments table for the admin dashboard.
   */
  SUPABASE_SERVICE_ROLE_KEY?: string;
  /** Claude API key for "Generate with AI". Secret. */
  ANTHROPIC_API_KEY?: string;
  /** Optional model override for AI writing help. */
  AI_MODEL?: string;
  /** Model for "Import my CV" (default claude-haiku-5-5). */
  AI_IMPORT_MODEL?: string;
  /** AI generations per signed-in user per day (default 20). */
  AI_DAILY_LIMIT?: string;
  /** UPI ID that takes payment by QR code while Razorpay is not set up. "off" turns it off. */
  UPI_ID?: string;
  /** Payee name shown in the customer's UPI app. */
  UPI_NAME?: string;
  /** Microsoft Clarity project id (heatmaps and session recordings). Unset means Clarity is off. */
  CLARITY_PROJECT_ID?: string;
}

/** Personal UPI used until Razorpay keys are added. */
export const DEFAULT_UPI_ID = '8921630688@pthdfc';

/** Pay-by-UPI-QR settings, or null when Razorpay is set up (it takes over) or UPI is turned off. */
export function upiSettings(env: Env): { id: string; name: string } | null {
  if (paymentsConfigured(env)) return null;
  const id = (env.UPI_ID ?? DEFAULT_UPI_ID).trim();
  if (!id || id === 'off' || !/^[\w.-]{2,256}@[a-zA-Z]{2,64}$/.test(id)) return null;
  return { id, name: (env.UPI_NAME || 'wemakesucess').slice(0, 50) };
}

/** ₹299 in paise. The server is the only source of truth for the price. */
export const PRICE_PAISE = 29900;

/** What a payment unlocks, and its price in paise. */
export type Product = 'resume' | 'cover';
export const PRICES: Record<Product, number> = { resume: PRICE_PAISE, cover: 9900 };
export const product = (v: unknown): Product => (v === 'cover' ? 'cover' : 'resume');
/** Products that can be bought right now. Cover letters are off until the feature is finished. */
export const forSale = (p: Product) => p !== 'cover' || SHOW_COVER_LETTERS;
export const CURRENCY = 'INR';

export const paymentsConfigured = (env: Env) =>
  !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.UNLOCK_SECRET);

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const fail = (status: number, error: string) => json({ error }, status);

/** Resume ids are client-generated UUIDs. */
export const RID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readJson(request: Request, maxBytes = 64_000): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

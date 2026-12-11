import type { Env } from './env.js';
import { TEMPLATES } from '../src/shared/resume.js';

const TEMPLATE_IDS: string[] = TEMPLATES.map((t) => t.id);

const API = 'https://api.razorpay.com/v1';

export interface RazorpayOrder {
  id: string;
  amount: number;
  amount_paid: number;
  currency: string;
  status: 'created' | 'attempted' | 'paid';
  receipt: string | null;
  notes: Record<string, string> | [];
  /** Unix seconds. */
  created_at?: number;
}

function auth(env: Env) {
  return 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
}

export async function createOrder(env: Env, body: { amount: number; currency: string; receipt: string; notes: Record<string, string> }) {
  const res = await fetch(`${API}/orders`, {
    method: 'POST',
    headers: { authorization: auth(env), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Razorpay order failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as RazorpayOrder;
}

export async function fetchOrder(env: Env, orderId: string): Promise<RazorpayOrder | null> {
  const res = await fetch(`${API}/orders/${encodeURIComponent(orderId)}`, { headers: { authorization: auth(env) } });
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Razorpay fetch order failed: ${res.status}`);
  return (await res.json()) as RazorpayOrder;
}

/** One page of the account's orders, newest first (Razorpay allows up to 100 per page). */
export async function listOrders(env: Env, skip: number, count = 100): Promise<RazorpayOrder[]> {
  const res = await fetch(`${API}/orders?count=${count}&skip=${skip}`, { headers: { authorization: auth(env) } });
  if (!res.ok) throw new Error(`Razorpay list orders failed: ${res.status}`);
  const body = (await res.json()) as { items?: RazorpayOrder[] };
  return Array.isArray(body.items) ? body.items : [];
}

export const orderRid = (o: RazorpayOrder) => (Array.isArray(o.notes) ? undefined : o.notes?.rid);

/** Which product an order was for, from its notes. Orders made before cover letters existed are resumes. */
export const orderProduct = (o: RazorpayOrder): 'resume' | 'cover' =>
  !Array.isArray(o.notes) && o.notes?.product === 'pdf_unlock_one_cover_letter' ? 'cover' : 'resume';

/** The resume design (template id) a resume order pays for. Absent on orders made before designs were sold separately. */
export const orderTemplate = (o: RazorpayOrder): string | undefined => {
  const t = Array.isArray(o.notes) ? undefined : o.notes?.tpl;
  return typeof t === 'string' && TEMPLATE_IDS.includes(t) ? t : undefined;
};

/** The signed-in account that created the order, from its notes (absent when sign-in is off). */
export const orderUser = (o: RazorpayOrder): string | null => {
  const uid = Array.isArray(o.notes) ? undefined : o.notes?.uid;
  return typeof uid === 'string' && /^[0-9a-f-]{36}$/i.test(uid) ? uid : null;
};

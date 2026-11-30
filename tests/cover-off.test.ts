import { describe, expect, it, vi } from 'vitest';
import { handleAi } from '../server/ai';
import { handleOrder, handleUpiClaim } from '../server/handlers';
import { SHOW_COVER_LETTERS } from '../src/shared/features';

const RID = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://x/api', { method: 'POST', body: JSON.stringify(body), headers });

describe('cover letters switched off', () => {
  it('is off for now', () => {
    expect(SHOW_COVER_LETTERS).toBe(false);
  });

  it('refuses a ₹99 cover letter order but still sells resumes', async () => {
    const env = { RAZORPAY_KEY_ID: 'rzp_test_abc', RAZORPAY_KEY_SECRET: 'sek', UNLOCK_SECRET: 'u' } as any;
    const fetch = vi.fn(async () => new Response(JSON.stringify({ id: 'order_1', amount: 29900, currency: 'INR' })));
    vi.stubGlobal('fetch', fetch);
    expect((await handleOrder(post({ rid: RID, product: 'cover' }), env)).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
    expect((await handleOrder(post({ rid: RID }), env)).status).toBe(200);
    vi.unstubAllGlobals();
  });

  it('refuses a cover letter UPI claim', async () => {
    const env = { UNLOCK_SECRET: 'u' } as any;
    expect((await handleUpiClaim(post({ rid: RID, utr: '433512345678', product: 'cover' }), env)).status).toBe(404);
  });

  it('refuses an AI cover letter draft', async () => {
    const env = { ANTHROPIC_API_KEY: 'k', SUPABASE_URL: 'https://sb.example', SUPABASE_ANON_KEY: 'a' } as any;
    const res = await handleAi(post({ kind: 'cover', context: { title: 'Engineer' } }, { authorization: 'Bearer t' }), env);
    expect(res.status).toBe(404);
  });
});

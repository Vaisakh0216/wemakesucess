import { afterEach, describe, expect, it, vi } from 'vitest';
import { hmacHex, signUnlock, verifyRazorpaySignature, verifyUnlock } from '../server/crypto';
import { handleAdminUnlock, handleConfig, handleOrder, handlePdf, handleRazorpaySync, handleRazorpayWebhook, handleRestore, handleUpiClaim, handleVerify } from '../server/handlers';
import { refFor, upiLink } from '../src/shared/upi';

// Cover letters are switched off on the site for now. These tests keep the
// ₹99 flow covered for when it comes back; cover-off.test.ts checks the off state.
vi.mock('../src/shared/features', () => ({ SHOW_COVER_LETTERS: true }));

const order = (c: { request: Request; env: any }) => handleOrder(c.request, c.env);
const verify = (c: { request: Request; env: any }) => handleVerify(c.request, c.env);
const restore = (c: { request: Request; env: any }) => handleRestore(c.request, c.env);
const config = (c: { env: any }) => handleConfig(c.env, false);

const env = { RAZORPAY_KEY_ID: 'rzp_test_abc', RAZORPAY_KEY_SECRET: 'sek', UNLOCK_SECRET: 'unlock-secret', } as any;
const RID = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const ctx = (body: unknown, e = env) =>
  ({ request: new Request('https://x/api', { method: 'POST', body: JSON.stringify(body) }), env: e }) as any;
const rzOrder = (over: object = {}) => ({
  id: 'order_ABC123456',
  amount: 29900,
  amount_paid: 29900,
  currency: 'INR',
  status: 'paid',
  receipt: 'r',
  notes: { rid: RID },
  ...over,
});
const mockRazorpay = (o: object | null) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/orders') && init?.method === 'POST') {
        const b = JSON.parse(String(init.body));
        return Response.json({ ...rzOrder({ status: 'created', amount_paid: 0 }), amount: b.amount, notes: b.notes });
      }
      return o ? Response.json(o) : new Response('{}', { status: 404 });
    }),
  );
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('config', () => {
  it('shares Supabase settings only when both are set', async () => {
    const off = await handleConfig({ SUPABASE_URL: 'https://x.supabase.co' }, false).json();
    expect(off.auth).toBeNull();
    const on = await handleConfig({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }, false).json();
    expect(on.auth).toEqual({ url: 'https://x.supabase.co', anonKey: 'anon' });
  });
});

describe('unlock tokens', () => {
  it('round-trips and rejects tampering', async () => {
    const t = await signUnlock({ rid: RID, oid: 'order_1', iat: 1 }, 's');
    expect(await verifyUnlock(t, 's')).toEqual({ rid: RID, oid: 'order_1', iat: 1 });
    expect(await verifyUnlock(t, 'other')).toBeNull();
    const [body, sig] = t.split('.');
    const forged = btoa(JSON.stringify({ rid: 'x', oid: 'order_1', iat: 1 })).replace(/=+$/, '');
    expect(await verifyUnlock(`${forged}.${sig}`, 's')).toBeNull();
    expect(await verifyUnlock(`${body}.`, 's')).toBeNull();
    expect(await verifyUnlock(42, 's')).toBeNull();
  });
  it('checks Razorpay signatures', async () => {
    const sig = await hmacHex('sek', 'order_1|pay_1');
    expect(await verifyRazorpaySignature('order_1', 'pay_1', sig, 'sek')).toBe(true);
    expect(await verifyRazorpaySignature('order_1', 'pay_2', sig, 'sek')).toBe(false);
  });
});

describe('/api/config', () => {
  it('reports demo mode without keys', async () => {
    const r = await (await config({ env: {} } as any)).json();
    expect(r).toMatchObject({ payments: false, serverPdf: false });
  });
  it('reports test mode with test keys and never leaks the secret', async () => {
    const text = await (await config({ env } as any)).text();
    expect(JSON.parse(text)).toMatchObject({ payments: true, testMode: true, amount: 29900 });
    expect(text).not.toContain('sek');
  });
});

describe('/api/order', () => {
  it('creates a ₹299 order tagged with the resume id', async () => {
    mockRazorpay(null);
    const res = await order(ctx({ rid: RID, amount: 1 }));
    const b = await res.json();
    expect(b).toMatchObject({ orderId: 'order_ABC123456', amount: 29900, keyId: 'rzp_test_abc' });
    const sent = JSON.parse(String((fetch as any).mock.calls[0][1].body));
    expect(sent).toMatchObject({ amount: 29900, currency: 'INR', notes: { rid: RID } });
  });
  it('rejects bad ids and unconfigured servers', async () => {
    expect((await order(ctx({ rid: 'nope' }))).status).toBe(400);
    expect((await order(ctx({ rid: RID }, {}))).status).toBe(503);
  });
});

describe('/api/verify', () => {
  const body = async (over: object = {}) => ({
    rid: RID,
    razorpay_order_id: 'order_ABC123456',
    razorpay_payment_id: 'pay_1',
    razorpay_signature: await hmacHex('sek', 'order_ABC123456|pay_1'),
    ...over,
  });
  it('issues a token for a correctly signed payment', async () => {
    mockRazorpay(rzOrder());
    const res = await verify(ctx(await body()));
    expect(res.status).toBe(200);
    const { token } = await res.json();
    expect((await verifyUnlock(token, 'unlock-secret'))?.rid).toBe(RID);
  });
  it('rejects a forged signature', async () => {
    mockRazorpay(rzOrder());
    expect((await verify(ctx(await body({ razorpay_signature: 'f'.repeat(64) })))).status).toBe(400);
  });
  it('rejects an order bought for a different resume', async () => {
    mockRazorpay(rzOrder({ notes: { rid: '00000000-0000-4000-8000-000000000000' } }));
    expect((await verify(ctx(await body()))).status).toBe(400);
  });
});

describe('/api/restore', () => {
  it('restores a paid order for the same resume', async () => {
    mockRazorpay(rzOrder());
    expect((await restore(ctx({ rid: RID, orderId: 'order_ABC123456' }))).status).toBe(200);
  });
  it('refuses unpaid orders and other resumes', async () => {
    mockRazorpay(rzOrder({ status: 'attempted', amount_paid: 0 }));
    expect((await restore(ctx({ rid: RID, orderId: 'order_ABC123456' }))).status).toBe(404);
    mockRazorpay(rzOrder({ notes: { rid: '00000000-0000-4000-8000-000000000000' } }));
    expect((await restore(ctx({ rid: RID, orderId: 'order_ABC123456' }))).status).toBe(403);
  });
});

describe('/api/pdf', () => {
  const resume = { contact: { name: 'Asha Rao' } };
  const render = vi.fn(async (html: string) => new TextEncoder().encode(html));
  const pdfCtx = (body: unknown) => new Request('https://site.example/api/pdf', { method: 'POST', body: JSON.stringify(body) });
  it('renders only with a valid token for the same resume', async () => {
    const token = await signUnlock({ rid: RID, oid: 'order_1', iat: 1 }, 'unlock-secret');
    const ok = await handlePdf(pdfCtx({ rid: RID, token, resume }), env, render);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-disposition')).toContain('Asha_Rao_Resume.pdf');
    const html = await ok.text();
    expect(html).toContain('https://site.example/fonts/');
    expect(html).toContain('Asha Rao');
    const other = await handlePdf(pdfCtx({ rid: '00000000-0000-4000-8000-000000000000', token, resume }), env, render);
    expect(other.status).toBe(402);
    expect((await handlePdf(pdfCtx({ rid: RID, token: 'x.y', resume }), env, render)).status).toBe(402);
  });
  it('reports when no renderer is available', async () => {
    expect((await handlePdf(pdfCtx({}), env, null)).status).toBe(501);
  });
});

describe('cover letters (₹99)', () => {
  const render = vi.fn(async (html: string) => new TextEncoder().encode(html));
  const pdfReq = (body: unknown) => new Request('https://site.example/api/pdf', { method: 'POST', body: JSON.stringify(body) });
  const coverNotes = { rid: RID, product: 'pdf_unlock_one_cover_letter' };

  it('creates a ₹99 order tagged as a cover letter', async () => {
    mockRazorpay(null);
    const res = await order(ctx({ rid: RID, product: 'cover' }));
    expect(res.status).toBe(200);
    expect((await res.json()).amount).toBe(9900);
  });

  it('issues a cover-only token for a ₹99 order, and rejects a ₹99 order posing as a resume', async () => {
    mockRazorpay(rzOrder({ amount: 9900, amount_paid: 9900, notes: coverNotes }));
    const res = await verify(ctx({ rid: RID, razorpay_order_id: 'order_ABC123456', razorpay_payment_id: 'pay_1', razorpay_signature: await hmacHex('sek', 'order_ABC123456|pay_1') }));
    expect(res.status).toBe(200);
    expect((await verifyUnlock((await res.json()).token, 'unlock-secret'))?.p).toBe('cover');
    mockRazorpay(rzOrder({ amount: 9900, amount_paid: 9900 }));
    expect((await restore(ctx({ rid: RID, orderId: 'order_ABC123456' }))).status).toBe(404);
  });

  it('a cover token renders only cover letters, and a resume token only resumes', async () => {
    const coverToken = await signUnlock({ rid: RID, oid: 'order_1', iat: 1, p: 'cover' }, 'unlock-secret');
    const resumeToken = await signUnlock({ rid: RID, oid: 'order_2', iat: 1 }, 'unlock-secret');
    const cover = { contact: { name: 'Asha Rao' }, recipient: { company: 'Infosys' }, body: 'Para one.\n\nPara two.' };
    const ok = await handlePdf(pdfReq({ rid: RID, token: coverToken, kind: 'cover', cover }), env, render);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-disposition')).toContain('Asha_Rao_Cover_Letter_Infosys.pdf');
    expect(await ok.text()).toContain('<p>Para two.</p>');
    expect((await handlePdf(pdfReq({ rid: RID, token: coverToken, resume: { contact: { name: 'X' } } }), env, render)).status).toBe(402);
    expect((await handlePdf(pdfReq({ rid: RID, token: resumeToken, kind: 'cover', cover }), env, render)).status).toBe(402);
  });
});

describe('pay by UPI QR (until Razorpay is set up)', () => {
  const upiReq = (body: unknown) => new Request('https://x/api/upi', { method: 'POST', body: JSON.stringify(body) });
  it('offers UPI only while Razorpay is not configured, and can be turned off', async () => {
    expect((await (await config({ env: {} })).json()).upi).toEqual({ id: '8921630688@pthdfc', name: 'aiBuildCV' });
    expect((await (await config({ env })).json()).upi).toBeNull();
    expect((await (await config({ env: { UPI_ID: 'off' } })).json()).upi).toBeNull();
  });
  it('builds a upi://pay link with the amount and a reference to the document', () => {
    const link = upiLink({ id: '8921630688@pthdfc', name: 'aiBuildCV', rupees: 299, note: `${refFor(RID)} resume` });
    expect(link).toBe('upi://pay?pa=8921630688%40pthdfc&pn=aiBuildCV&am=299.00&cu=INR&tn=WMS3F2B8C1E%20resume');
  });
  it('unlocks with a 12-digit UPI reference, logs it, and signs a token of the right product', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const e = { UNLOCK_SECRET: 'unlock-secret' };
    const res = await handleUpiClaim(upiReq({ rid: RID, utr: '4335 1234 5678', product: 'cover' }), e);
    expect(res.status).toBe(200);
    const { orderId, token } = await res.json();
    expect(orderId).toBe('upi_433512345678');
    expect(await verifyUnlock(token, 'unlock-secret')).toMatchObject({ rid: RID, oid: orderId, p: 'cover' });
    expect(String(log.mock.calls[0][0])).toContain('"event":"upi_claim"');
    expect(String(log.mock.calls[0][0])).toContain('"rupees":99');
    log.mockRestore();
  });
  it('rejects bad references, and works without a signing secret (browser print)', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    expect((await handleUpiClaim(upiReq({ rid: RID, utr: '12345' }), {})).status).toBe(400);
    expect((await handleUpiClaim(upiReq({ rid: 'x', utr: '433512345678' }), {})).status).toBe(400);
    expect((await handleUpiClaim(upiReq({ rid: RID, utr: '433512345678' }), env)).status).toBe(503);
    const r = await (await handleUpiClaim(upiReq({ rid: RID, utr: '433512345678' }), {})).json();
    expect(r.token).toBeUndefined();
  });
  it('needs a signed-in account when sign-in is on, and names it in the log', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const e = { SUPABASE_URL: 'https://sb.example', SUPABASE_ANON_KEY: 'anon', UNLOCK_SECRET: 'unlock-secret' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) =>
        String(url) === 'https://sb.example/auth/v1/user' && new Headers(init?.headers).get('authorization') === 'Bearer good'
          ? Response.json({ id: 'user-1', email: 'asha@example.com' })
          : new Response('{}', { status: 401 }),
      ),
    );
    const req = (token?: string) =>
      new Request('https://x/api/upi', {
        method: 'POST',
        headers: token ? { authorization: `Bearer ${token}` } : {},
        body: JSON.stringify({ rid: RID, utr: '433512345678' }),
      });
    expect((await handleUpiClaim(req(), e)).status).toBe(401);
    expect((await handleUpiClaim(req('forged'), e)).status).toBe(401);
    const ok = await handleUpiClaim(req('good'), e);
    expect(ok.status).toBe(200);
    expect(String(log.mock.calls.at(-1)?.[0])).toContain('"account":"asha@example.com"');
    log.mockRestore();
  });

  it('with UPI off, re-signs a token only for a claim already on the signed-in account', async () => {
    const e = { ...env, SUPABASE_URL: 'https://sb.example', SUPABASE_ANON_KEY: 'anon' };
    const rows: Record<string, unknown[]> = { '433512345678': [{ product: 'resume', status: 'pending' }], '999912345678': [{ product: 'resume', status: 'rejected' }] };
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        seen.push(u);
        if (new Headers(init?.headers).get('authorization') !== 'Bearer good') return new Response('{}', { status: 401 });
        if (u.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1', email: 'asha@example.com' });
        const utr = u.match(/reference=eq\.(\d+)/)?.[1] ?? '';
        return Response.json(rows[utr] ?? []);
      }),
    );
    const req = (utr: string, token = 'good') =>
      new Request('https://x/api/upi', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ rid: RID, utr }) });
    const ok = await handleUpiClaim(req('433512345678'), e);
    expect(ok.status).toBe(200);
    const { orderId, token } = await ok.json();
    expect(orderId).toBe('upi_433512345678');
    expect(await verifyUnlock(token, 'unlock-secret')).toMatchObject({ rid: RID, oid: orderId });
    expect(seen.some((u) => u.includes('/rest/v1/payments?') && u.includes(`doc_id=eq.${RID}`) && u.includes('method=eq.upi'))).toBe(true);
    // Unknown, rejected, or someone else's reference: no token, and nothing is recorded.
    expect((await handleUpiClaim(req('111112345678'), e)).status).toBe(503);
    expect((await handleUpiClaim(req('999912345678'), e)).status).toBe(503);
    expect((await handleUpiClaim(req('433512345678', 'forged'), e)).status).toBe(503);
    expect(seen.some((u) => u.includes('record_upi_claim'))).toBe(false);
  });

  it('records the claim as pending in the payments table, as the signed-in user', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return String(url).endsWith('/auth/v1/user') ? Response.json({ id: 'user-1', email: 'asha@example.com' }) : new Response(null, { status: 204 });
      }),
    );
    const e = { SUPABASE_URL: 'https://sb.example', SUPABASE_ANON_KEY: 'anon' };
    const res = await handleUpiClaim(
      new Request('https://x/api/upi', {
        method: 'POST',
        headers: { authorization: 'Bearer good' },
        body: JSON.stringify({ rid: RID, utr: '433512345678', product: 'cover', name: 'Asha' }),
      }),
      e,
    );
    expect(res.status).toBe(200);
    const rpc = calls.find((c) => c.url === 'https://sb.example/rest/v1/rpc/record_upi_claim');
    expect(rpc).toBeTruthy();
    expect(new Headers(rpc!.init?.headers).get('authorization')).toBe('Bearer good');
    expect(JSON.parse(String(rpc!.init?.body))).toEqual({ p_doc: RID, p_product: 'cover', p_utr: '433512345678', p_name: 'Asha', p_email: '' });
  });

  it('still unlocks when recording the claim fails', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/auth/v1/user') ? Response.json({ id: 'user-1', email: 'a@x.com' }) : new Response('{}', { status: 500 }),
      ),
    );
    const res = await handleUpiClaim(
      new Request('https://x/api/upi', { method: 'POST', headers: { authorization: 'Bearer good' }, body: JSON.stringify({ rid: RID, utr: '433512345678' }) }),
      { SUPABASE_URL: 'https://sb.example', SUPABASE_ANON_KEY: 'anon', UNLOCK_SECRET: 'unlock-secret' },
    );
    expect(res.status).toBe(200);
    expect((await res.json()).token).toBeTruthy();
    expect(String(err.mock.calls[0][0])).toContain('supabase_rpc_failed');
  });
});

describe('admin', () => {
  it('exports payments as CSV without letting spreadsheets run formulas', async () => {
    const { toCsv } = await import('../src/admin/api');
    expect(toCsv([{ a: 'x,y', b: '=HYPERLINK("e")', c: 3 }])).toBe('a,b,c\n"x,y","\'=HYPERLINK(""e"")",3');
    expect(toCsv([])).toBe('');
  });
});

describe('Razorpay with sign-in and the payments table', () => {
  const UID = '11111111-2222-4333-8444-555555555555';
  const live = { ...env, SUPABASE_URL: 'https://sb.example', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', RAZORPAY_WEBHOOK_SECRET: 'whsec' };
  const stub = (o: object | null) => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, init });
        if (u.endsWith('/auth/v1/user'))
          return new Headers(init?.headers).get('authorization') === 'Bearer good' ? Response.json({ id: UID, email: 'a@b.c' }) : new Response('{}', { status: 401 });
        if (u.includes('/rest/v1/rpc/')) return new Response(null, { status: 204 });
        if (u.endsWith('/orders') && init?.method === 'POST') {
          const b = JSON.parse(String(init.body));
          return Response.json({ ...rzOrder({ status: 'created', amount_paid: 0 }), amount: b.amount, notes: b.notes });
        }
        return o ? Response.json(o) : new Response('{}', { status: 404 });
      }),
    );
    return calls;
  };
  const req = (body: unknown, headers: Record<string, string> = {}) =>
    new Request('https://x/api', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const recorded = (calls: { url: string; init?: RequestInit }[]) =>
    calls.filter((c) => c.url.endsWith('/rpc/record_razorpay_payment')).map((c) => JSON.parse(String(c.init?.body)));

  it('needs a signed-in account to start a payment, and puts it in the order notes', async () => {
    const calls = stub(null);
    expect((await handleOrder(req({ rid: RID }), live)).status).toBe(401);
    expect((await handleOrder(req({ rid: RID }, { authorization: 'Bearer good' }), live)).status).toBe(200);
    const sent = JSON.parse(String(calls.find((c) => c.url.endsWith('/orders'))!.init!.body));
    expect(sent.notes).toEqual({ rid: RID, product: 'pdf_unlock_one_resume', uid: UID });
  });

  it('verify records the sale as the account in the order notes', async () => {
    const calls = stub(rzOrder({ notes: { rid: RID, uid: UID } }));
    const res = await handleVerify(
      req({ rid: RID, razorpay_order_id: 'order_ABC123456', razorpay_payment_id: 'pay_1', razorpay_signature: await hmacHex('sek', 'order_ABC123456|pay_1') }),
      live,
    );
    expect(res.status).toBe(200);
    expect(recorded(calls)).toEqual([{ p_user: UID, p_doc: RID, p_product: 'resume', p_amount: 29900, p_order: 'order_ABC123456' }]);
    const rpc = calls.find((c) => c.url.endsWith('/rpc/record_razorpay_payment'))!;
    expect(new Headers(rpc.init?.headers).get('authorization')).toBe('Bearer service');
  });

  const hook = (evt: object) => JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: 'order_ABC123456' } } }, ...evt });

  it('webhook: records a paid order when the signature matches', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const calls = stub(rzOrder({ amount: 9900, amount_paid: 9900, notes: { rid: RID, product: 'pdf_unlock_one_cover_letter', uid: UID } }));
    const raw = hook({});
    const res = await handleRazorpayWebhook(req(raw, { 'x-razorpay-signature': await hmacHex('whsec', raw) }), live);
    expect(res.status).toBe(200);
    expect(recorded(calls)).toEqual([{ p_user: UID, p_doc: RID, p_product: 'cover', p_amount: 9900, p_order: 'order_ABC123456' }]);
  });

  it('webhook: rejects a bad signature, ignores other events and unpaid orders', async () => {
    const calls = stub(rzOrder({ status: 'attempted', amount_paid: 0 }));
    const raw = hook({});
    expect((await handleRazorpayWebhook(req(raw, { 'x-razorpay-signature': 'f'.repeat(64) }), live)).status).toBe(400);
    expect((await handleRazorpayWebhook(req(raw), live)).status).toBe(400);
    const other = hook({ event: 'payment.failed' });
    expect((await handleRazorpayWebhook(req(other, { 'x-razorpay-signature': await hmacHex('whsec', other) }), live)).status).toBe(200);
    expect((await handleRazorpayWebhook(req(raw, { 'x-razorpay-signature': await hmacHex('whsec', raw) }), live)).status).toBe(200);
    expect(recorded(calls)).toEqual([]);
  });

  it('webhook: is off without its secret', async () => {
    expect((await handleRazorpayWebhook(req('{}'), { ...live, RAZORPAY_WEBHOOK_SECRET: undefined })).status).toBe(503);
  });

  describe('admin: sync from Razorpay', () => {
    type Rpc = (fn: string, body: any, auth: string | null) => Response;
    const setup = (orders: object[], rpc: Rpc) => {
      const calls: { fn: string; body: any; auth: string | null }[] = [];
      vi.spyOn(console, 'log').mockImplementation(() => {});
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init?: RequestInit) => {
          const u = String(url);
          const m = u.match(/\/rpc\/(\w+)$/);
          if (m) {
            const c = { fn: m[1], body: JSON.parse(String(init?.body)), auth: new Headers(init?.headers).get('authorization') };
            calls.push(c);
            return rpc(c.fn, c.body, c.auth);
          }
          if (u.includes('/orders?')) return Response.json({ items: orders });
          return new Response('{}', { status: 404 });
        }),
      );
      return calls;
    };
    const adminOk: Rpc = (fn, _b, auth) => {
      if (fn === 'is_admin') return Response.json(auth === 'Bearer admin');
      if (fn === 'admin_record_razorpay_payment') return Response.json({ added: true, doc: 'fixed' });
      if (fn === 'record_razorpay_payment') return Response.json({ code: '23502', message: 'null value in column "doc_id"' }, { status: 400 });
      return new Response('{}', { status: 404 });
    };
    const paidOrders = [
      rzOrder({ id: 'order_PAID000001', created_at: 1764600000, notes: { rid: RID, uid: UID, product: 'pdf_unlock_one_resume' } }),
      rzOrder({ id: 'order_OPEN000001', status: 'created', amount_paid: 0 }),
      rzOrder({ id: 'order_LINK000001', notes: [] }),
    ];

    it('is only for super admins', async () => {
      setup(paidOrders, adminOk);
      expect((await handleRazorpaySync(req({}), live)).status).toBe(401);
      expect((await handleRazorpaySync(req({}, { authorization: 'Bearer someone' }), live)).status).toBe(403);
    });

    it('adds paid orders from this site with the buyer, date and a signed unlock, and skips the rest', async () => {
      const calls = setup(paidOrders, adminOk);
      const r = await (await handleRazorpaySync(req({}, { authorization: 'Bearer admin' }), live)).json();
      expect(r).toMatchObject({ scanned: 3, paid: 2, skipped: 1, auto: { ok: true, webhook: true } });
      expect(r.orders).toEqual([
        { order: 'order_PAID000001', at: '2025-12-01T14:40:00.000Z', product: 'resume', rupees: 299, added: true, doc: 'fixed' },
      ]);
      const rec = calls.find((c) => c.fn === 'admin_record_razorpay_payment')!;
      expect(rec.auth).toBe('Bearer admin');
      expect(rec.body).toMatchObject({ p_user: UID, p_doc: RID, p_product: 'resume', p_amount: 29900, p_order: 'order_PAID000001' });
      expect(await verifyUnlock(rec.body.p_unlock.token, 'unlock-secret')).toMatchObject({ rid: RID, oid: 'order_PAID000001' });
    });

    it('says why payments are not saved on their own', async () => {
      setup([], adminOk);
      const noKey = await (await handleRazorpaySync(req({}, { authorization: 'Bearer admin' }), { ...live, SUPABASE_SERVICE_ROLE_KEY: undefined })).json();
      expect(noKey.auto).toEqual({ ok: false, problem: 'service_key_missing', webhook: true });

      setup([], (fn, b, a) => (fn === 'record_razorpay_payment' ? Response.json({ message: 'Invalid API key' }, { status: 401 }) : adminOk(fn, b, a)));
      const bad = await (await handleRazorpaySync(req({}, { authorization: 'Bearer admin' }), live)).json();
      expect(bad.auto).toMatchObject({ ok: false, problem: 'service_key_rejected' });

      setup([], (fn, b, a) =>
        fn === 'record_razorpay_payment' ? Response.json({ code: 'PGRST202', message: 'Could not find the function' }, { status: 404 }) : adminOk(fn, b, a),
      );
      const missing = await (await handleRazorpaySync(req({}, { authorization: 'Bearer admin' }), live)).json();
      expect(missing.auto).toMatchObject({ ok: false, problem: 'function_missing' });
    });
  });
});

describe('admin free download', () => {
  const authEnv = { ...env, SUPABASE_URL: 'https://sb.supabase.co', SUPABASE_ANON_KEY: 'anon' };
  const req = (body: unknown, token?: string) =>
    new Request('https://x/api/admin-unlock', {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(body),
    });
  const mockIsAdmin = (yes: boolean) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        expect(String(url)).toBe('https://sb.supabase.co/rest/v1/rpc/is_admin');
        return Response.json(yes);
      }),
    );

  it('gives a super admin a signed unlock for the right product', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    mockIsAdmin(true);
    const res = await handleAdminUnlock(req({ rid: RID }, 'admin-token'), authEnv);
    expect(res.status).toBe(200);
    const { token, orderId } = await res.json();
    expect(orderId).toBe('admin_free');
    expect(await verifyUnlock(token, 'unlock-secret')).toMatchObject({ rid: RID, oid: 'admin_free' });
    const cover = await (await handleAdminUnlock(req({ rid: RID, product: 'cover' }, 'admin-token'), authEnv)).json();
    expect((await verifyUnlock(cover.token, 'unlock-secret'))?.p).toBe('cover');
    // The token is passed to Supabase as the user's own sign-in.
    expect((fetch as any).mock.calls[0][1].headers.authorization).toBe('Bearer admin-token');
  });

  it('refuses normal users and signed-out requests', async () => {
    mockIsAdmin(false);
    expect((await handleAdminUnlock(req({ rid: RID }, 'user-token'), authEnv)).status).toBe(403);
    expect((await handleAdminUnlock(req({ rid: RID }), authEnv)).status).toBe(401);
    expect((await handleAdminUnlock(req({ rid: RID }, 't'), env)).status).toBe(503);
  });
});

describe('each resume design is its own purchase', () => {
  const render = vi.fn(async (html: string) => new TextEncoder().encode(html));
  const pdf = (token: string, template: string) =>
    handlePdf(
      new Request('https://site.example/api/pdf', { method: 'POST', body: JSON.stringify({ rid: RID, token, resume: { template, contact: { name: 'Asha Rao' } } }) }),
      env,
      render,
    );
  it('the order names the design, and verify/restore sign a token for that design only', async () => {
    mockRazorpay(null);
    await order(ctx({ rid: RID, template: 'classic' }));
    const sent = JSON.parse(String((fetch as any).mock.calls[0][1].body));
    expect(sent.notes).toMatchObject({ rid: RID, tpl: 'classic' });

    mockRazorpay(rzOrder({ notes: { rid: RID, tpl: 'classic' } }));
    const res = await verify(
      ctx({ rid: RID, razorpay_order_id: 'order_ABC123456', razorpay_payment_id: 'pay_1', razorpay_signature: await hmacHex('sek', 'order_ABC123456|pay_1') }),
    );
    const { token, template } = await res.json();
    expect(template).toBe('classic');
    expect((await verifyUnlock(token, 'unlock-secret'))?.t).toBe('classic');
    expect((await pdf(token, 'classic')).status).toBe(200);
    const other = await pdf(token, 'modern');
    expect(other.status).toBe(402);
    expect((await other.json()).error).toBe('design_not_paid');

    const r = await (await restore(ctx({ rid: RID, orderId: 'order_ABC123456' }))).json();
    expect(r.template).toBe('classic');
  });
  it('ignores unknown design names, and older tokens without a design still download', async () => {
    mockRazorpay(null);
    await order(ctx({ rid: RID, template: '<script>' }));
    expect(JSON.parse(String((fetch as any).mock.calls[0][1].body)).notes.tpl).toBeUndefined();
    const legacy = await signUnlock({ rid: RID, oid: 'order_1', iat: 1 }, 'unlock-secret');
    expect((await pdf(legacy, 'executive')).status).toBe(200);
  });
  it('a UPI claim is for the design on screen', async () => {
    const upiEnv = { UNLOCK_SECRET: 'unlock-secret', UPI_ID: 'shop@upi' } as any;
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const res = await handleUpiClaim(ctx({ rid: RID, utr: '123456789012', template: 'compact' }, upiEnv).request, upiEnv);
    const { token } = await res.json();
    expect((await verifyUnlock(token, 'unlock-secret'))?.t).toBe('compact');
  });
});

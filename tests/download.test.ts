// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/download', () => ({ printResume: vi.fn(), printCover: vi.fn() }));
import { printResume } from '../src/download';
import { downloadPdf, type ServerConfig } from '../src/payments';
import { SAMPLE } from '../src/shared/resume';

const rid = '11111111-1111-4111-8111-111111111111';
const cfg = { payments: true, testMode: false, amount: 29900, serverPdf: true, auth: null } as ServerConfig;
const pdf = () => new Response('%PDF', { headers: { 'content-type': 'application/pdf' } });

beforeEach(() => {
  localStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.mocked(printResume).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('downloading a paid resume', () => {
  it('saves a real file named after the candidate', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('Ananya_Krishnan_Resume.pdf');
    });
    vi.stubGlobal('fetch', vi.fn(async () => pdf()));
    expect(await downloadPdf(SAMPLE, { rid, orderId: 'order_1', token: 't' }, cfg)).toEqual({ how: 'file' });
    expect(click).toHaveBeenCalled();
    expect(printResume).not.toHaveBeenCalled();
  });

  it('retries a server error once before falling back to print, and says why', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', f);
    expect(await downloadPdf(SAMPLE, { rid, orderId: 'order_1', token: 't' }, cfg)).toEqual({ how: 'print', why: 'http_500' });
    expect(f).toHaveBeenCalledTimes(2);
    expect(printResume).toHaveBeenCalled();
  });

  it('gets a token for an older UPI purchase instead of printing', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const f = vi.fn(async (url: string) =>
      url === '/api/upi' ? Response.json({ orderId: 'upi_123456789012', token: 'fresh' }) : pdf(),
    );
    vi.stubGlobal('fetch', f);
    const r = await downloadPdf(SAMPLE, { rid, orderId: 'upi_123456789012', upi: true }, cfg, 'jwt');
    expect(r.how).toBe('file');
    expect(JSON.parse((f.mock.calls[1] as any)[1].body).token).toBe('fresh');
  });

  it('prints only when server PDFs are off', async () => {
    vi.stubGlobal('fetch', vi.fn());
    expect(await downloadPdf(SAMPLE, { rid, orderId: 'o', token: 't' }, { ...cfg, serverPdf: false })).toEqual({
      how: 'print',
      why: 'server_pdf_off',
    });
  });
});

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

describe('in-app browser detection', () => {
  it('spots Instagram and Facebook, not normal browsers', async () => {
    const { inAppBrowser, chromeIntent } = await import('../src/carry');
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14; SM-A146B Build/UP1A; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 Instagram 358.0.0.51.97 Android')).toBe('instagram');
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/470.0]')).toBe('facebook');
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toBeNull();
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1')).toBeNull();
    expect(chromeIntent('https://www.aibuildcv.com/carry?a=1&d=xyz')).toBe(
      'intent://www.aibuildcv.com/carry?a=1&d=xyz#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fwww.aibuildcv.com%2Fcarry%3Fa%3D1%26d%3Dxyz;end',
    );
  });
});

describe('carrying a resume to another browser', () => {
  it('packs the resume into the link and opens it as a new document', async () => {
    const { carryLink, takeCarried } = await import('../src/carry');
    const { SAMPLE } = await import('../src/shared/resume');
    const data = { ...SAMPLE, contact: { ...SAMPLE.contact, name: 'Asha Menon' } };
    const { url, photoDropped } = await carryLink({ title: 'For Infosys', data }, true);
    expect(photoDropped).toBe(false);
    const u = new URL(url);
    expect(u.pathname).toBe('/carry');
    expect(u.searchParams.get('buy')).toBe('1');
    expect(u.searchParams.get('a')).toMatch(/^[0-9a-f-]{36}$/);

    localStorage.clear(); // the other browser
    vi.resetModules();
    const fresh = await import('../src/carry');
    const doc = await fresh.takeCarried(u.searchParams.get('d')!);
    expect(doc?.title).toBe('For Infosys');
    expect(doc?.data.contact.name).toBe('Asha Menon');
    const { listDocs } = await import('../src/docs');
    expect(listDocs().map((d) => d.id)).toEqual([doc!.id]);
  });

  it('drops a photo that would make the link too long', async () => {
    const { carryLink } = await import('../src/carry');
    const { SAMPLE } = await import('../src/shared/resume');
    // Random bytes do not compress, like a real JPEG.
    const bytes = crypto.getRandomValues(new Uint8Array(60_000));
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const photo = 'data:image/jpeg;base64,' + btoa(bin);
    const { url, photoDropped } = await carryLink({ title: 'R', data: { ...SAMPLE, photo } });
    expect(photoDropped).toBe(true);
    expect(url.length).toBeLessThan(60_000);
  });

  it('rejects a broken link', async () => {
    const { takeCarried } = await import('../src/carry');
    await expect(takeCarried('not-a-resume')).rejects.toBeTruthy();
    expect(await takeCarried('')).toBeNull();
  });
});

describe('reminder list', () => {
  it('keeps signed-in finishers who did not pay, once each', async () => {
    const { pickReminders } = await import('../src/admin/Reminders');
    const j = (email: string | null, furthest: number) => ({ email, furthest, last_at: '2026-12-07T10:00:00Z' }) as any;
    expect(pickReminders([j('a@x.in', 5), j(null, 7), j('b@x.in', 3), j('c@x.in', 9), j('A@x.in', 7), j('d@x.in', 8)]).map((p) => p.email)).toEqual([
      'a@x.in',
      'd@x.in',
    ]);
  });
});

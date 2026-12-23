// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { coverFromResume, coverHTML } from '../src/shared/cover.js';
import { linksHTML, phoneHTML, plainText, resumeHTML } from '../src/shared/render.js';
import { normalizeResume, SAMPLE, SAMPLE_AE } from '../src/shared/resume.js';

describe('contact links', () => {
  it('links a phone number and keeps it as typed', () => {
    expect(phoneHTML('+91 98450 12345')).toBe('<a href="tel:+919845012345">+91 98450 12345</a>');
    expect(phoneHTML('+44 (0)20 7946 0958')).toContain('href="tel:+442079460958"');
    expect(phoneHTML('(+91) 98450-12345')).toContain('href="tel:+919845012345"');
  });
  it('links two numbers typed in one field and leaves other text alone', () => {
    expect(phoneHTML('Mob: 98450 12345 / 98470 12345')).toBe(
      'Mob: <a href="tel:9845012345">98450 12345</a> / <a href="tel:9847012345">98470 12345</a>',
    );
    expect(phoneHTML('ask <me>')).toBe('ask &lt;me&gt;');
    expect(phoneHTML('')).toBe('');
  });
  it('links email and portfolio addresses, never unsafe ones', () => {
    expect(linksHTML('asha@gmail.com')).toBe('<a href="mailto:asha@gmail.com">asha@gmail.com</a>');
    expect(linksHTML('github.com/asha, asha.dev?x=1')).toBe(
      '<a href="https://github.com/asha">github.com/asha</a>, <a href="https://asha.dev?x=1">asha.dev?x=1</a>',
    );
    expect(linksHTML('javascript:alert(1)')).toBe('javascript:alert(1)');
    expect(linksHTML('My portfolio')).toBe('My portfolio');
  });
  it('are on resumes and cover letters', () => {
    const r = { ...SAMPLE, contact: { ...SAMPLE.contact, website: 'ananya.dev' } };
    for (const html of [resumeHTML(r), coverHTML(coverFromResume(r))])
      for (const href of ['mailto:ananya.k@example.com', 'tel:+919845012345', 'https://ananya.dev']) expect(html).toContain(`href="${href}"`);
  });
});

describe('passport details', () => {
  const contact = { ...SAMPLE_AE.contact, passportNo: 'N1234567', passportIssued: '12 Mar 2020', passportPlace: 'Kochi', passportExpiry: '11 Mar 2030' };
  const r = normalizeResume({ ...SAMPLE_AE, contact });
  const line = 'Passport No: N1234567 | Passport issued: 12 Mar 2020, Kochi | Passport expiry: 11 Mar 2030';

  it('print on their own line on UAE resumes, only when filled in', () => {
    expect(plainText(r)).toContain(`Availability: Immediate\n${line}\n`);
    expect(resumeHTML(r)).toContain('Passport No: N1234567');
    expect(resumeHTML(SAMPLE_AE)).not.toContain('Passport');
  });
  it('stay off India resumes and cover letters', () => {
    expect(resumeHTML({ ...r, market: 'in' })).not.toContain('N1234567');
    expect(JSON.stringify(coverFromResume(r))).not.toContain('N1234567');
  });
  it('are never put in the open-in-Chrome link', async () => {
    const { carryLink, unpack } = await import('../src/carry');
    const { url } = await carryLink({ title: 'R', data: r });
    const got = await unpack(new URL(url).searchParams.get('d')!);
    expect(got?.data.contact.name).toBe(r.contact.name);
    expect(JSON.stringify(got)).not.toContain('N1234567');
  });
});

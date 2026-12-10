import { describe, expect, it } from 'vitest';
import { atsChecks } from '../src/shared/ats';
import { parseResumeText } from '../src/shared/parse';
import { plainText, resumeHTML } from '../src/shared/render';
import { normalizeResume, SAMPLE, SAMPLE_AE } from '../src/shared/resume';

describe('UAE resumes', () => {
  it('print nationality, visa and availability under the contact line, in reading order', () => {
    const html = resumeHTML(SAMPLE_AE);
    const order = ['Arjun Menon', 'arjun.menon@example.com', 'Nationality: Indian', 'Visa: Visit visa', 'Availability: Immediate', 'Professional Summary', 'Work Experience'];
    const pos = order.map((s) => html.indexOf(s));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(html).toContain('Core Skills');
    expect(plainText(SAMPLE_AE)).toMatch(/Nationality: Indian \| Visa: Visit visa .* \| Availability: Immediate\n\nPROFESSIONAL SUMMARY/);
  });

  it('switching back to India keeps the details saved but leaves them off the page', () => {
    const india = { ...SAMPLE_AE, market: 'in' as const };
    expect(resumeHTML(india)).not.toContain('Nationality');
    expect(resumeHTML(india)).toContain('<h2>Summary</h2>');
    expect(normalizeResume(india).contact.nationality).toBe('Indian');
  });

  it('leaves out empty details and India resumes are unchanged', () => {
    const r = normalizeResume({ ...SAMPLE_AE, contact: { ...SAMPLE_AE.contact, visa: '', licence: '' } });
    expect(resumeHTML(r)).not.toContain('Visa:');
    expect(resumeHTML(SAMPLE)).not.toContain('details');
    expect(normalizeResume({}).market).toBe('in');
    expect(normalizeResume({ market: 'xx' }).market).toBe('in');
  });

  it('photo-free version hides a saved photo', () => {
    const photo = 'data:image/jpeg;base64,AAAA';
    const r = normalizeResume({ ...SAMPLE_AE, photo, layout: { ...SAMPLE_AE.layout, photoHidden: true } });
    expect(r.photo).toBe(photo);
    expect(resumeHTML(r)).not.toContain('<img');
    expect(resumeHTML({ ...r, layout: { ...r.layout, photoHidden: false } })).toContain('<img');
  });

  it('adds UAE recruiter checks only for UAE resumes', () => {
    // UAE adds hiring details; its location check replaces the generic one.
    expect(atsChecks(SAMPLE_AE).length).toBe(atsChecks(SAMPLE).length + 1);
    expect(atsChecks(SAMPLE_AE).filter((c) => c.cat === 'contact').every((c) => c.ok)).toBe(true);
    const missing = { ...SAMPLE_AE, contact: { ...SAMPLE_AE.contact, visa: '' } };
    expect(atsChecks(missing).some((c) => !c.ok && /visa/.test(c.fix))).toBe(true);
  });

  it('import picks up UAE hiring details and sets the market', () => {
    const r = parseResumeText(`FAAZ AHMED
Accountant
faaz@example.com | +971 50 555 1234 | Dubai, UAE
Nationality: Indian | Visa: Employment Visa | Notice period: 30 days
SUMMARY
Accountant with 5 years of experience in UAE VAT filing and month-end close for trading companies.`);
    expect(r.market).toBe('ae');
    expect(r.contact.nationality).toBe('Indian');
    expect(r.contact.visa).toBe('Employment Visa');
    expect(r.contact.availability).toBe('30 days');
  });
});

describe('photo position', () => {
  const photo = 'data:image/jpeg;base64,AAAA';
  it('defaults to the right for UAE and the left for India, and keeps a chosen side', () => {
    expect(normalizeResume({ market: 'ae', photo }).layout.photoPos).toBe('right');
    expect(normalizeResume({ photo }).layout.photoPos).toBe('left');
    expect(normalizeResume({ market: 'ae', layout: { photoPos: 'left' } }).layout.photoPos).toBe('left');
    expect(resumeHTML(normalizeResume({ ...SAMPLE_AE, photo }))).toContain('has-photo photo-right');
    expect(resumeHTML(normalizeResume({ ...SAMPLE, photo }))).toContain('has-photo photo-left');
  });
});

import { whatsappLink } from '../src/admin/api';
describe('whatsappLink (admin phone column)', () => {
  it('reads Indian and UAE numbers with or without a country code', () => {
    expect(whatsappLink('+91 98765 43210')).toBe('https://wa.me/919876543210');
    expect(whatsappLink('98765 43210')).toBe('https://wa.me/919876543210');
    expect(whatsappLink('098765 43210')).toBe('https://wa.me/919876543210');
    expect(whatsappLink('+971 55 234 8890')).toBe('https://wa.me/971552348890');
    expect(whatsappLink('055 234 8890')).toBe('https://wa.me/971552348890');
    expect(whatsappLink('00971 55 234 8890')).toBe('https://wa.me/971552348890');
    expect(whatsappLink('12345')).toBeNull();
  });
});

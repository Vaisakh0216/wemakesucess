// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { atsReport, jdKeywords, keywordMatch } from '../src/shared/ats';
import { parseResumeText } from '../src/shared/parse';
import { plainText } from '../src/shared/render';
import { SAMPLE } from '../src/shared/resume';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

const CV = `RAHUL NAIR
Sales Executive
rahul.nair@example.com | +91 98470 11111 | Kochi, Kerala
SUMMARY
I am a hard working sales person looking for a job.
EXPERIENCE
Sales Executive, Lulu Hypermarket    Jun 2021 – Present
• Responsible for handling customers
• Worked on billing counter
EDUCATION
B.Com, St. Albert's College    2018 – 2021
`;

describe('ATS score of an uploaded CV', () => {
  it('scores the file text and lists fixes, biggest gain first', () => {
    const r = parseResumeText(CV);
    const rep = atsReport(r, { text: CV });
    expect(rep.score).toBeGreaterThan(20);
    expect(rep.score).toBeLessThan(70);
    expect(rep.fixes.length).toBeGreaterThan(4);
    expect(rep.fixes[0].gain).toBeGreaterThanOrEqual(rep.fixes[rep.fixes.length - 1].gain);
    // It found no Skills heading and has weak phrases and "I".
    expect(rep.fixes.some((f) => /standard headings/.test(f.fix))).toBe(true);
    expect(rep.fixes.some((f) => /responsible for/.test(f.fix))).toBe(true);
    expect(rep.categories.map((c) => c.id)).toContain('format');
  });

  it('marks unreadable icon characters and column layouts', () => {
    const icons = CV.replace('rahul', ' rahul') + ''.repeat(30);
    const cols = CV.split('\n').map((l) => l + '      Skills column text').join('\n');
    const r = parseResumeText(CV);
    expect(atsReport(r, { text: icons }).fixes.some((f) => /could not be read/.test(f.fix))).toBe(true);
    expect(atsReport(r, { text: cols }).fixes.some((f) => /columns/.test(f.fix))).toBe(true);
    expect(atsReport(r, { text: CV }).fixes.some((f) => /columns/.test(f.fix))).toBe(false);
  });

  it('scores a strong resume high but not a blind 100', () => {
    const own = atsReport(SAMPLE);
    expect(own.score).toBeGreaterThanOrEqual(80);
    expect(own.score).toBeLessThan(95);
    // Without a job description, the keyword match is still open.
    expect(own.fixes.some((f) => f.action === 'jd')).toBe(true);
    expect(atsReport(SAMPLE, { text: plainText(SAMPLE) }).score).toBeGreaterThanOrEqual(80);
  });

  it('marks down buzzwords, missing numbers, mixed date styles and odd section names', () => {
    const weak = {
      ...SAMPLE,
      summary: 'Hard working and passionate engineer. ' + SAMPLE.summary,
      experience: SAMPLE.experience.map((e, i) => ({ ...e, start: i ? '07/2019' : e.start, bullets: e.bullets.replace(/\d+/g, 'many') })),
      custom: [{ title: 'My Journey', body: 'Things I did' }],
    };
    const rep = atsReport(weak);
    expect(rep.score).toBeLessThan(atsReport(SAMPLE).score - 15);
    for (const re of [/buzzword|proof/, /number/, /same way/, /My Journey/]) expect(rep.fixes.some((f) => re.test(f.fix))).toBe(true);
  });
});

describe('job description keywords', () => {
  const JD = 'Hiring a Backend Engineer with 5+ years in Java, Spring Boot and microservices. Kafka, PostgreSQL, Terraform and GraphQL needed. Build microservices on AWS.';
  it('picks the important words, not filler', () => {
    const ks = jdKeywords(JD).map((k) => k.word);
    expect(ks).toContain('microservices');
    expect(ks).toContain('kafka');
    expect(ks).not.toContain('years');
    expect(ks).not.toContain('hiring');
    expect(ks).not.toContain('5+');
  });
  it('finds what the resume has and what it misses', () => {
    const m = keywordMatch(plainText(SAMPLE), JD);
    expect(m.found).toContain('kafka');
    expect(m.missing).toContain('terraform');
    const rep = atsReport(SAMPLE, { jd: JD });
    expect(rep.score).toBeLessThan(100);
    expect(rep.fixes.find((f) => f.cat === 'match' && /keywords/.test(f.pass))?.fix).toMatch(/terraform/);
  });
});

describe('score checks kept until paid', () => {
  it('stores a check, carries it to another browser, and becomes a resume with the same id', async () => {
    const { saveCheck, getCheck, checkToResume } = await import('../src/checks');
    const data = parseResumeText(CV);
    const id = crypto.randomUUID();
    saveCheck({ id, title: 'Rahul CV', fileName: 'rahul.pdf', createdAt: new Date().toISOString(), data, jd: '', report: atsReport(data, { text: CV }) });
    const c = getCheck(id)!;
    expect(c.report.fixes.length).toBeGreaterThan(0);
    const { listDocs } = await import('../src/docs');
    expect(listDocs().some((d) => d.id === id)).toBe(false);

    const { carryLink } = await import('../src/carry');
    const { url } = await carryLink({ title: c.title, data: c.data }, true, c);
    localStorage.clear();
    vi.resetModules();
    const carry = await import('../src/carry');
    const got = await carry.unpack(new URL(url).searchParams.get('d')!);
    expect(got?.check?.id).toBe(id);
    expect(got?.check?.report.score).toBe(c.report.score);
    // Still not in My Documents until paid.
    const docs = await import('../src/docs');
    expect(docs.listDocs().length).toBe(0);
    const checks = await import('../src/checks');
    const doc = checks.checkToResume(checks.getCheck(id)!);
    expect(doc.id).toBe(id);
    expect(docs.listDocs().map((d) => d.id)).toEqual([id]);
  });
});

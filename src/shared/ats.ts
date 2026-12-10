import type { Resume, SectionKey } from './resume.js';
import { foundHeadings } from './parse.js';
import { commaItems, plainItems, richPlain } from './rich.js';
import { plainText } from './render.js';

/**
 * ATS score. Deterministic (no AI needed): the same rules recruiters' tracking
 * systems trip on, each worth points. Used live in the editor and for the score
 * of an uploaded CV, where the raw text of the file adds format checks.
 */

export type AtsCategory = 'format' | 'contact' | 'sections' | 'impact' | 'length' | 'match';

export const CATEGORY_NAMES: Record<AtsCategory, string> = {
  format: 'ATS can read it',
  contact: 'Contact details',
  sections: 'Standard sections',
  impact: 'Achievements',
  length: 'Length & wording',
  match: 'Job description match',
};

export interface AtsCheck {
  ok: boolean;
  /** Shown when the check passes. */
  pass: string;
  /** Shown when it fails: what to fix. */
  fix: string;
  /** Where the issue is, for pins on the preview and jumping to the editor. */
  section: SectionKey | 'contact' | null;
  cat: AtsCategory;
  /** Points this check is worth, and how many it earned (partial credit allowed). */
  points: number;
  got: number;
}

export interface AtsOptions {
  /** Raw text of an uploaded file: adds checks on how readable the file itself is. */
  text?: string;
  /** A job description to match keywords against. */
  jd?: string;
}

export interface AtsReport {
  score: number;
  checks: AtsCheck[];
  categories: { id: AtsCategory; name: string; got: number; points: number; pct: number }[];
  /** Failed or partial checks, biggest gain first. */
  fixes: (AtsCheck & { gain: number })[];
  keywords: { found: string[]; missing: string[] } | null;
}

const VERBS =
  /^(led|built|designed|developed|created|launched|managed|improved|reduced|increased|cut|delivered|introduced|migrated|mentored|drove|owned|automated|implemented|analysed|analyzed|optimised|optimized|grew|negotiated|trained|planned|achieved|resolved|streamlined|established|coordinated|recovered|shipped|won|handled|supported|prepared|conducted|organised|organized|executed|generated|maintained|oversaw|spearheaded|tested|wrote|sold|processed|opened|exceeded|closed|served|upsold|converted|acquired|onboarded|ranked|assisted|collaborated|completed|configured|consolidated|coached|created|deployed|directed|doubled|earned|enhanced|expanded|facilitated|guided|headed|hired|identified|initiated|integrated|launched|lowered|modernised|modernized|monitored|operated|partnered|presented|produced|promoted|raised|rebuilt|redesigned|reorganised|reorganized|researched|restructured|revamped|saved|scaled|secured|simplified|solved|standardised|standardized|taught|transformed|tripled|upgraded|audited|budgeted|calculated|compiled|reconciled|forecasted|recruited|resolved|treated|diagnosed|inspected|installed|repaired|scheduled|supervised|translated|visited|engineered|architected|refactored|debugged|published|authored|contributed)\b/i;
const WEAK = /\b(responsible for|duties (included|include)|worked on|helped (with|to)|in charge of|tasks included)\b/i;
const FIRST_PERSON = /(^|[\s,])(I|me|my|myself)\b/;

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function check(cat: AtsCategory, points: number, share: number, pass: string, fix: string, section: AtsCheck['section']): AtsCheck {
  const got = Math.round(points * clamp(share) * 10) / 10;
  return { cat, points, got, ok: got >= points, pass, fix, section };
}

export function atsChecks(r: Resume, opts: AtsOptions = {}): AtsCheck[] {
  const c = r.contact;
  const money = r.market === 'ae' ? 'AED' : '₹';
  const jobs = r.experience.filter((e) => e.role || e.company);
  const bullets = jobs.flatMap((e) => plainItems(e.bullets));
  const sumWords = words(richPlain(r.summary));
  const share = (test: (b: string) => boolean) => (bullets.length ? bullets.filter(test).length / bullets.length : 0);
  const skills = commaItems(r.skills).length;
  const body = plainText(r);
  const total = words(opts.text ?? body);
  const out: AtsCheck[] = [];

  /* ---- ATS can read it ---- */
  if (opts.text !== undefined) {
    const t = opts.text;
    const visible = t.replace(/\s/g, '');
    const odd = (visible.match(/[�-]/g) ?? []).length;
    const oddShare = visible.length ? odd / visible.length : 1;
    out.push(
      check(
        'format',
        8,
        oddShare < 0.002 ? 1 : oddShare < 0.02 ? 0.5 : 0,
        'All text in the file is readable',
        odd
          ? `${odd} characters could not be read (icons or a special font). Use a plain font and write “Email”, “Phone” as words instead of icons.`
          : 'Some text could not be read.',
        'contact',
      ),
    );
    const heads = foundHeadings(t);
    const std = (['experience', 'education', 'skills'] as const).filter((k) => heads.has(k));
    out.push(
      check(
        'format',
        8,
        std.length / 3,
        'Standard headings found: Experience, Education, Skills',
        `An ATS could only find ${std.length ? std.join(', ') : 'none'} of the standard headings. Name your sections exactly “Experience”, “Education” and “Skills”.`,
        null,
      ),
    );
    const lines = t.split('\n').filter((l) => l.trim());
    // Text laid out in columns or tables comes out as lines with wide gaps between unrelated pieces.
    const DATE_ONLY = /(19|20)\d{2}|present|current/i;
    const gapped = lines.filter((l) => /\S {3,}\S/.test(l.trim()) && !DATE_ONLY.test(l.split(/ {3,}/).pop() ?? '')).length;
    const colShare = lines.length ? gapped / lines.length : 0;
    out.push(
      check(
        'format',
        6,
        colShare < 0.12 ? 1 : colShare < 0.3 ? 0.5 : 0,
        'Single column: reads in the right order',
        'Your CV looks like it uses columns or a table. Many ATS read across the columns and mix your lines up. Use a single-column layout.',
        null,
      ),
    );
  } else {
    out.push({ cat: 'format', points: 22, got: 22, ok: true, pass: 'Single-column layout, standard headings, real text', fix: '', section: null });
  }

  /* ---- Contact ---- */
  out.push(
    check(
      'contact',
      6,
      ((c.name.trim() ? 1 : 0) + (/\S+@\S+\.\S+/.test(c.email) ? 1 : 0) + (c.phone.replace(/\D/g, '').length >= 6 ? 1 : 0)) / 3,
      'Name, email and phone are present',
      'Add your full name, a valid email and a phone number at the top.',
      'contact',
    ),
    check('contact', 3, c.title.trim() ? 1 : 0, 'Target job title under your name', 'Add the job title you are applying for under your name; ATS match on it.', 'contact'),
    ...(r.market === 'ae' ? [] : [check('contact', 2, c.location.trim() ? 1 : 0, 'City and location shown', 'Add your city, e.g. “Kochi, Kerala”. Recruiters filter candidates by location.', 'contact')]),
    check('contact', 2, c.linkedin.trim() ? 1 : 0, 'LinkedIn profile linked', 'Add your LinkedIn profile link; most recruiters check it.', 'contact'),
  );
  if (r.market === 'ae')
    out.push(
      check(
        'contact',
        3,
        [c.nationality, c.visa, c.availability].filter((x) => x.trim()).length / 3,
        'Nationality, visa status and availability shown',
        'UAE recruiters screen on these first: add your nationality, visa status and availability.',
        'contact',
      ),
      check('contact', 2, c.location.trim() ? 1 : 0, 'Current location shown', 'Add where you are now, e.g. “Dubai, UAE” or “Kochi, India (relocating to UAE)”.', 'contact'),
    );

  /* ---- Sections ---- */
  out.push(
    check(
      'sections',
      5,
      sumWords >= 25 && sumWords <= 90 ? 1 : sumWords > 0 ? 0.5 : 0,
      `Summary length is ${sumWords} words`,
      sumWords ? `Your summary has ${sumWords} words. Aim for 25 to 90: who you are, your strongest result, the role you want.` : 'Add a 2 to 3 line summary: who you are, your strongest result, the role you want.',
      'summary',
    ),
    check(
      'sections',
      6,
      jobs.length === 0 ? 0 : jobs.filter((e) => e.start && e.end).length / jobs.length,
      'Every job has start and end dates',
      jobs.length ? 'Add start and end dates to every job (use “Present” for your current one).' : 'Add your work experience or internships, with dates.',
      'experience',
    ),
    check('sections', 4, r.education.some((e) => e.degree || e.school) ? 1 : 0, 'Education included', 'Add at least one education entry.', 'education'),
    check(
      'sections',
      6,
      skills >= 6 ? 1 : skills / 6,
      `${skills} skills listed`,
      `${skills ? `Only ${skills} skills listed.` : 'No skills listed.'} List at least 6, using the job description’s wording.`,
      'skills',
    ),
  );

  /* ---- Achievements ---- */
  const wanted = 3 * Math.min(jobs.length, 2);
  out.push(
    check(
      'impact',
      6,
      jobs.length ? bullets.length / wanted : 0,
      `${bullets.length} achievement lines in Experience`,
      'Give your recent jobs at least 3 achievement lines each.',
      'experience',
    ),
    check('impact', 6, share((b) => VERBS.test(b.replace(/^[^A-Za-z]+/, ''))) / 0.6, 'Achievements start with action verbs', 'Start more lines with verbs like Led, Built, Reduced, Launched.', 'experience'),
    check('impact', 8, share((b) => /\d/.test(b)) / 0.4, 'Results are quantified', `Add numbers (%, ${money}, targets, time saved) to at least 40% of your lines.`, 'experience'),
    check(
      'impact',
      3,
      bullets.length && !bullets.some((b) => WEAK.test(b)) ? 1 : 0,
      'No weak phrases like “responsible for”',
      'Replace “responsible for” and “worked on” with what you achieved: “Cut costs 12% by…”.',
      'experience',
    ),
  );

  /* ---- Length & wording ---- */
  const firstPerson = [richPlain(r.summary), ...bullets].some((s) => FIRST_PERSON.test(s));
  const long = bullets.filter((b) => words(b) > 35).length;
  const starts = bullets.map((b) => b.split(/\s+/)[0]?.toLowerCase()).filter(Boolean);
  const repeated = [...new Set(starts)].find((w) => starts.filter((x) => x === w).length >= 4);
  out.push(
    check(
      'length',
      4,
      total >= 200 && total <= 1000 ? 1 : total >= 120 && total <= 1300 ? 0.5 : 0,
      `Good length: about ${total} words`,
      total < 200 ? `Only about ${total} words. Add more detail to your experience and skills (aim for 300 to 800).` : `About ${total} words is long. Cut to the last 10 years and your best results (aim for 300 to 800).`,
      'experience',
    ),
  );
  if (bullets.length)
    out.push(
      check('length', 2, firstPerson ? 0 : 1, 'No “I” or “my”', 'Drop “I” and “my”: write “Led a team of 5”, not “I led my team”.', 'summary'),
      check('length', 2, long ? 0 : 1, 'Achievement lines are short and scannable', `${long} line${long === 1 ? ' is' : 's are'} over 35 words. Split them or keep one result per line.`, 'experience'),
      check(
        'length',
        2,
        repeated ? 0 : 1,
        'Varied action verbs',
        `“${(repeated ?? '').charAt(0).toUpperCase() + (repeated ?? '').slice(1)}” starts 4 or more lines. Vary them: Led, Built, Grew, Cut.`,
        'experience',
      ),
    );
  else out.push(check('length', 6, 0, '', 'Write your experience as short achievement lines, one result per line, starting with a verb.', 'experience'));

  /* ---- Job description match ---- */
  if (opts.jd?.trim()) {
    const kw = keywordMatch(opts.text ?? body, opts.jd);
    if (kw.found.length + kw.missing.length)
      out.push(
        check(
          'match',
          20,
          kw.found.length / (kw.found.length + kw.missing.length) / 0.75,
          `Matches ${kw.found.length} of ${kw.found.length + kw.missing.length} job keywords`,
          `Add these words from the job description where they are true for you: ${kw.missing.slice(0, 8).join(', ')}.`,
          'skills',
        ),
      );
  }
  return out;
}

export function atsScore(checks: AtsCheck[]): number {
  const points = checks.reduce((a, x) => a + x.points, 0);
  return points ? Math.round((checks.reduce((a, x) => a + x.got, 0) / points) * 100) : 0;
}

export function atsReport(r: Resume, opts: AtsOptions = {}): AtsReport {
  const checks = atsChecks(r, opts);
  const ids = [...new Set(checks.map((c) => c.cat))];
  return {
    score: atsScore(checks),
    checks,
    categories: ids.map((id) => {
      const xs = checks.filter((c) => c.cat === id);
      const got = xs.reduce((a, x) => a + x.got, 0);
      const points = xs.reduce((a, x) => a + x.points, 0);
      return { id, name: CATEGORY_NAMES[id], got, points, pct: Math.round((got / points) * 100) };
    }),
    fixes: checks
      .filter((c) => !c.ok)
      .map((c) => ({ ...c, gain: Math.max(1, Math.round(((c.points - c.got) / checks.reduce((a, x) => a + x.points, 0)) * 100)) }))
      .sort((a, b) => b.gain - a.gain),
    keywords: opts.jd?.trim() ? keywordMatch(opts.text ?? plainText(r), opts.jd) : null,
  };
}

/** How the score reads, for labels. */
export const scoreBand = (n: number) => (n >= 80 ? 'Strong' : n >= 60 ? 'Needs work' : 'At risk');

/* ---------- Keywords ---------- */

const STOP = new Set(
  `a an the and or but if of to in on for with by at from as is are be been being was were will would can could should may might must shall do does did have has had having this that these those it its we our you your they their them he she his her i me my us
  not no nor so than too very just also any all each every both few more most other some such only own same into over under about above below up down out off again further then once here there when where why how what which who whom whose
  job role position hiring hire candidate candidates applicant company team teams work working works year years experience experienced requirement requirements required require preferred plus strong good excellent great ability able skills skill knowledge understanding
  including include includes etc e.g ie i.e new well within across using use used make makes making based per via like least minimum must-have nice-to-have responsibilities responsibility duties looking join opportunity apply salary benefits location office remote hybrid full time part
  day days month months week weeks one two three four five six seven eight nine ten first key related relevant similar various multiple other others overall level high highly etc. people person help ensure provide providing support`.split(/\s+/),
);

const norm = (w: string) => w.toLowerCase().replace(/^[^a-z0-9+#.]+|[^a-z0-9+#]+$/g, '');
const stem = (w: string) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** The words that matter in a job description, most repeated first. */
export function jdKeywords(jd: string, max = 20): { key: string; word: string }[] {
  const tokens = jd.split(/[\s,;:()/|"“”‘’!?]+/).map(norm).filter(Boolean);
  const score = new Map<string, number>();
  const first = new Map<string, number>();
  /** The word as the job description wrote it, for display. */
  const shown = new Map<string, string>();
  const add = (k: string, n: number, i: number, as: string) => {
    score.set(k, (score.get(k) ?? 0) + n);
    if (!first.has(k)) (first.set(k, i), shown.set(k, as));
  };
  const skip = (t: string) => STOP.has(t) || t.length < 2 || /^\d+\+?$/.test(t) || (t.length < 3 && !/[+#]/.test(t));
  tokens.forEach((t, i) => {
    if (skip(t)) return;
    add(stem(t), 1, i, t);
    const next = tokens[i + 1];
    if (next && !skip(next) && next.length >= 3) add(`${t} ${stem(next)}`, 0.6, i, `${t} ${next}`);
  });
  const ranked = [...score.entries()]
    // Two-word phrases only when they repeat; single words always count.
    .filter(([k, n]) => (k.includes(' ') ? n >= 1.2 : true))
    .sort((a, b) => b[1] - a[1] || first.get(a[0])! - first.get(b[0])!)
    .map(([k]) => k);
  const out: string[] = [];
  for (const k of ranked) {
    if (out.length >= max) break;
    // Skip a word already covered by a chosen phrase, and vice versa.
    if (out.some((o) => o.split(' ').includes(k) || k.split(' ').includes(o))) continue;
    out.push(k);
  }
  return out.map((key) => ({ key, word: shown.get(key) ?? key }));
}

export function keywordMatch(resumeText: string, jd: string): { found: string[]; missing: string[] } {
  const have = new Set(resumeText.split(/[\s,;:()/|"“”‘’!?]+/).map(norm).filter(Boolean).map(stem));
  const flat = ' ' + [...resumeText.split(/[\s,;:()/|"“”‘’!?]+/).map(norm).filter(Boolean).map(stem)].join(' ') + ' ';
  const found: string[] = [];
  const missing: string[] = [];
  for (const { key, word } of jdKeywords(jd)) (key.includes(' ') ? flat.includes(` ${key} `) : have.has(key)) ? found.push(word) : missing.push(word);
  return { found, missing };
}

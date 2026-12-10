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
  /** 'jd': the fix is to paste a job description (the editor opens that box). */
  action?: 'jd';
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

/** Share of items that pass, 0..1 (0 for an empty list). */
const shareOf = <T>(xs: T[], test: (x: T) => boolean) => (xs.length ? xs.filter(test).length / xs.length : 0);
/** 1 inside [lo, hi], falling off linearly to 0 at [zeroLo, zeroHi]. */
const band = (v: number, zeroLo: number, lo: number, hi: number, zeroHi: number) =>
  v < lo ? clamp((v - zeroLo) / (lo - zeroLo)) : v > hi ? clamp((zeroHi - v) / (zeroHi - hi)) : 1;

const BUZZ = /\b(hard[- ]?working|dynamic|team player|go[- ]getter|self[- ]motivated|results?[- ]oriented|result[- ]driven|detail[- ]oriented|passionate|dedicated|synergy|think outside the box|quick learner|seeking a challenging)\b/i;
const SYMBOLS = /[←-⇿☀-➿⬀-⯿\u{1F300}-\u{1FAFF}]/u;
const ODD_EMAIL = /(cute|cool|sweet|king|queen|baby|love|sexy|rock|star|angel|boy|girl|devil|smart|hot|prince|princess)/i;
const STANDARD_TITLES = /^(summary|profile|objective|experience|work experience|employment|education|skills|projects|certifications?|courses|training|awards|achievements|honou?rs|volunteering|volunteer experience|languages|interests|hobbies|publications|references|leadership|activities|extra[- ]?curricular activities|internships?|personal details|declaration|accomplishments|licen[cs]es)$/i;
const dateKind = (d: string) =>
  /^(present|current|now|till date|ongoing)$/i.test(d.trim())
    ? null
    : /^[A-Za-z]{3,9}\.?\s+\d{4}$/.test(d.trim())
      ? 'month'
      : /^\d{1,2}[/.-]\d{2,4}$/.test(d.trim())
        ? 'numeric'
        : /^\d{4}$/.test(d.trim())
          ? 'year'
          : d.trim()
            ? 'other'
            : null;

export function atsChecks(r: Resume, opts: AtsOptions = {}): AtsCheck[] {
  const c = r.contact;
  const money = r.market === 'ae' ? 'AED' : '₹';
  const jobs = r.experience.filter((e) => e.role || e.company);
  const perJob = jobs.map((e) => plainItems(e.bullets));
  const bullets = perJob.flat();
  const summary = richPlain(r.summary);
  const sumWords = words(summary);
  const share = (test: (b: string) => boolean) => shareOf(bullets, test);
  const skillList = commaItems(r.skills);
  const skills = skillList.length;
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
        6,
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
        6,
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
        4,
        colShare < 0.12 ? 1 : colShare < 0.3 ? 0.5 : 0,
        'Single column: reads in the right order',
        'Your CV looks like it uses columns or a table. Many ATS read across the columns and mix your lines up. Use a single-column layout.',
        null,
      ),
    );
  } else {
    const odd = r.custom.filter((x) => x.title.trim() && x.body.trim() && !STANDARD_TITLES.test(x.title.trim()));
    out.push(
      check(
        'format',
        3,
        odd.length ? 0 : 1,
        'Every section has a heading an ATS recognises',
        `ATS may not file “${odd[0]?.title.trim()}” anywhere. Use a standard heading (Projects, Certifications, Awards…) or move it into one.`,
        'custom',
      ),
    );
  }
  const symbolic = [body].some((t) => SYMBOLS.test(t));
  out.push(
    check('format', 3, symbolic ? 0 : 1, 'No icons, emoji or arrows in the text', 'Remove icons, emoji and arrow symbols: many ATS turn them into “?” or drop the line.', null),
  );

  /* ---- Contact ---- */
  const local = c.email.split('@')[0] ?? '';
  out.push(
    check(
      'contact',
      5,
      ((c.name.trim().split(/\s+/).length >= 2 ? 1 : c.name.trim() ? 0.5 : 0) + (/\S+@\S+\.\S+/.test(c.email) ? 1 : 0) + (c.phone.replace(/\D/g, '').length >= 10 ? 1 : 0)) / 3,
      'Full name, email and phone are present',
      'Add your full name (first and last), a valid email and a 10-digit phone number with country code.',
      'contact',
    ),
    check(
      'contact',
      2,
      /\S+@\S+\.\S+/.test(c.email) && !ODD_EMAIL.test(local) && (local.match(/\d/g) ?? []).length < 4 ? 1 : 0,
      'Professional email address',
      'Use a plain email built from your name, like firstname.lastname@gmail.com.',
      'contact',
    ),
    check('contact', 2, c.title.trim() ? 1 : 0, 'Target job title under your name', 'Add the job title you are applying for under your name; ATS match on it.', 'contact'),
    ...(r.market === 'ae'
      ? []
      : [check('contact', 1.5, c.location.trim() ? 1 : 0, 'City and location shown', 'Add your city, e.g. “Kochi, Kerala”. Recruiters filter candidates by location.', 'contact')]),
    check('contact', 1.5, /linkedin\.com\/in\/\S+/i.test(c.linkedin) ? 1 : c.linkedin.trim() ? 0.5 : 0, 'LinkedIn profile linked', 'Add your full LinkedIn profile link (linkedin.com/in/your-name); most recruiters check it.', 'contact'),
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
      check('contact', 1.5, c.location.trim() ? 1 : 0, 'Current location shown', 'Add where you are now, e.g. “Dubai, UAE” or “Kochi, India (relocating to UAE)”.', 'contact'),
    );

  /* ---- Sections ---- */
  out.push(
    check(
      'sections',
      4,
      band(sumWords, 0, 35, 80, 140),
      `Summary is ${sumWords} words: focused`,
      sumWords
        ? `Your summary has ${sumWords} words. Aim for 35 to 80: who you are, years of experience, your strongest result, the role you want.`
        : 'Add a 3 to 4 line summary: who you are, years of experience, your strongest result, the role you want.',
      'summary',
    ),
    check(
      'sections',
      4,
      jobs.length ? shareOf(jobs, (e) => !!(e.start.trim() && e.end.trim())) : 0,
      'Every job has start and end dates',
      jobs.length ? 'Add start and end dates to every job (use “Present” for your current one).' : 'Add your work experience or internships, with dates.',
      'experience',
    ),
    check(
      'sections',
      2,
      r.education.some((e) => e.degree && e.school) ? (r.education.some((e) => e.end.trim()) ? 1 : 0.5) : r.education.some((e) => e.degree || e.school) ? 0.4 : 0,
      'Education with degree, institution and year',
      'Give each education entry the degree, the institution and the year you finished.',
      'education',
    ),
    check(
      'sections',
      4,
      band(skills, 0, 8, 20, 35),
      `${skills} skills listed`,
      skills > 20 ? `${skills} skills is a lot. Keep the 10 to 20 that match the job; long lists look like keyword stuffing.` : `${skills ? `Only ${skills} skills listed.` : 'No skills listed.'} List 8 to 20, using the job description’s wording.`,
      'skills',
    ),
  );

  /* ---- Achievements ---- */
  if (!bullets.length)
    out.push(
      check(
        'impact',
        30,
        0,
        '',
        jobs.length
          ? 'Your jobs have no achievement lines. Add 3 to 6 per job, each starting with a verb and ending with a number: “Cut billing errors 30% by…”.'
          : 'Add your experience (jobs, internships or projects) with 3 to 6 achievement lines each, starting with a verb and ending with a number.',
        'experience',
      ),
    );
  else out.push(
    check(
      'impact',
      6,
      perJob.length ? perJob.reduce((a, b, i) => a + band(b.length, 0, i < 2 ? 3 : 2, 6, 10), 0) / perJob.length : 0,
      'Each job has 3 to 6 achievement lines',
      'Give your recent jobs 3 to 6 achievement lines each (2 or more for older ones).',
      'experience',
    ),
    check('impact', 7, share((b) => VERBS.test(b.replace(/^[^A-Za-z]+/, ''))) / 0.8, 'Achievements start with action verbs', 'Start every line with a strong verb: Led, Built, Reduced, Launched, Grew.', 'experience'),
    check(
      'impact',
      10,
      share((b) => /\d/.test(b)) / 0.6,
      'Most results are quantified',
      `Only ${Math.round(share((b) => /\d/.test(b)) * 100)}% of your lines have a number. Add %, ${money}, counts, targets or time saved to at least 60%.`,
      'experience',
    ),
    check(
      'impact',
      3,
      bullets.length ? 1 - share((b) => WEAK.test(b)) * 2 : 0,
      'No weak phrases like “responsible for”',
      'Replace “responsible for” and “worked on” with what you achieved: “Cut costs 12% by…”.',
      'experience',
    ),
    check(
      'impact',
      4,
      share((b) => words(b) >= 8 && words(b) <= 30),
      'Achievement lines are 8 to 30 words',
      `${bullets.filter((b) => words(b) < 8).length} lines are too short to show a result and ${bullets.filter((b) => words(b) > 30).length} are too long. Aim for 8 to 30 words: action, what, result.`,
      'experience',
    ),
  );

  /* ---- Length & wording ---- */
  const firstPerson = [summary, ...bullets].filter((s) => FIRST_PERSON.test(s)).length;
  const starts = bullets.map((b) => b.split(/\s+/)[0]?.toLowerCase()).filter(Boolean);
  const repeated = [...new Set(starts)].find((w) => starts.filter((x) => x === w).length >= 3);
  const kinds = new Set(jobs.flatMap((e) => [dateKind(e.start), dateKind(e.end)]).filter(Boolean));
  const buzz = [summary, ...bullets].join(' ').match(new RegExp(BUZZ.source, 'gi')) ?? [];
  out.push(
    check(
      'length',
      5,
      band(total, 80, 400, 850, 1400),
      `Good length: about ${total} words`,
      total < 400
        ? `About ${total} words. Recruiters expect more detail: aim for 400 to 850 (a full page).`
        : `About ${total} words is long. Cut to the last 10 years and your best results (aim for 400 to 850).`,
      'experience',
    ),
    check('length', 2, sumWords + bullets.length === 0 ? 0 : firstPerson ? 0 : 1, 'No “I” or “my”', 'Drop “I” and “my”: write “Led a team of 5”, not “I led my team”.', 'summary'),
    check(
      'length',
      2,
      bullets.length ? (repeated ? 0 : 1) : 0,
      'Varied action verbs',
      repeated ? `“${repeated.charAt(0).toUpperCase() + repeated.slice(1)}” starts 3 or more lines. Vary them: Led, Built, Grew, Cut.` : 'Write achievement lines that start with varied verbs.',
      'experience',
    ),
    check('length', 2, sumWords + bullets.length === 0 ? 0 : buzz.length ? 0 : 1, 'No empty buzzwords', `Replace “${buzz[0] ?? 'hard working'}” with proof: a result or a number says it better.`, 'summary'),
    check('length', 2, jobs.length && kinds.size <= 1 ? 1 : 0, 'Dates written one way', jobs.length ? 'Write every date the same way, e.g. “Apr 2022 – Present”.' : 'Add dated experience.', 'experience'),
  );

  /* ---- Job match ---- */
  const titleWords = c.title.toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length >= 3 && !STOP.has(w));
  const mentions = (summary + ' ' + jobs.map((e) => e.role).join(' ')).toLowerCase();
  out.push(
    check(
      'match',
      4,
      titleWords.length ? shareOf(titleWords, (w) => mentions.includes(w)) : 0,
      'Target title echoed in summary or job titles',
      c.title.trim() ? `Use the words of your target title (“${c.title.trim()}”) in your summary or job titles; ATS rank exact title matches higher.` : 'Add a target job title and repeat it in your summary.',
      'summary',
    ),
  );
  const proof = (summary + ' ' + bullets.join(' ') + ' ' + r.projects.map((p) => p.bullets).join(' ')).toLowerCase();
  const backed = skillList.filter((k) => proof.includes(k.toLowerCase().replace(/\s*\(.*\)$/, '')));
  out.push(
    check(
      'match',
      6,
      skills ? backed.length / skills / 0.5 : 0,
      'Skills backed by your experience',
      `${skills ? `Only ${backed.length} of ${skills} skills` : 'No skills'} appear in your summary or achievements. Show your top skills in action, e.g. “Built … in ${skillList[0] ?? 'Excel'}”.`,
      'experience',
    ),
  );
  const kw = opts.jd?.trim() ? keywordMatch(opts.text ?? body, opts.jd) : null;
  out.push(
    kw && kw.found.length + kw.missing.length
      ? check(
          'match',
          15,
          kw.found.length / (kw.found.length + kw.missing.length) / 0.8,
          `Matches ${kw.found.length} of ${kw.found.length + kw.missing.length} job keywords`,
          `Add these words from the job description where they are true for you: ${kw.missing.slice(0, 8).join(', ')}.`,
          'skills',
        )
      : {
          ...check('match', 15, 0, '', 'Paste the job description you are applying to. ATS score you mainly on its keywords, so without it we cannot check the match.', null),
          action: 'jd' as const,
        },
  );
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
/** Light stemming so "mentored", "mentoring" and "mentors" all match "mentor". */
const stem = (w: string) =>
  w.length > 6 && w.endsWith('ing')
    ? w.slice(0, -3)
    : w.length > 5 && w.endsWith('ed') && !w.endsWith('eed')
      ? w.slice(0, -2)
      : w.length > 4 && w.endsWith('s') && !w.endsWith('ss')
        ? w.slice(0, -1)
        : w;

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

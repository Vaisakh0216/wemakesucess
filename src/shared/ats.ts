import type { Resume, SectionKey } from './resume.js';
import { commaItems, plainItems, richPlain } from './rich.js';

export interface AtsCheck {
  ok: boolean;
  /** Shown when the check passes. */
  pass: string;
  /** Shown when it fails: what to fix. */
  fix: string;
  /** Where the issue is, for pins on the preview and jumping to the editor. */
  section: SectionKey | 'contact' | null;
}

const VERBS =
  /^(led|built|designed|developed|created|launched|managed|improved|reduced|increased|cut|delivered|introduced|migrated|mentored|drove|owned|automated|implemented|analysed|analyzed|optimised|optimized|grew|negotiated|trained|planned|achieved|resolved|streamlined|established|coordinated|recovered|shipped|won|handled|supported|prepared|conducted|organised|organized|executed|generated|maintained|oversaw|spearheaded|tested|wrote|sold|processed|opened|exceeded|closed|served|upsold|converted|acquired|onboarded|ranked)\b/i;

export function atsChecks(r: Resume): AtsCheck[] {
  const c = r.contact;
  const jobs = r.experience.filter((e) => e.role || e.company);
  const bullets = jobs.flatMap((e) => plainItems(e.bullets));
  const words = richPlain(r.summary).split(/\s+/).filter(Boolean).length;
  const share = (re: RegExp) => (bullets.length ? bullets.filter((b) => re.test(b)).length / bullets.length : 0);
  const skills = commaItems(r.skills).length;
  return [
    {
      ok: !!c.name.trim() && /\S+@\S+\.\S+/.test(c.email) && c.phone.replace(/\D/g, '').length >= 6,
      pass: 'Name, email and phone are present',
      fix: 'Add your full name, a valid email and a phone number.',
      section: 'contact',
    },
    {
      ok: !!c.title.trim(),
      pass: 'Target job title under your name',
      fix: 'Add the job title you are applying for; ATS match on it.',
      section: 'contact',
    },
    {
      ok: words >= 25 && words <= 90,
      pass: `Summary length is ${words} words`,
      fix: `Summary has ${words} words. Aim for 25 to 90.`,
      section: 'summary',
    },
    {
      ok: jobs.length > 0 && jobs.every((e) => e.start && e.end),
      pass: 'Every job has start and end dates',
      fix: 'Add start and end dates to every job (use “Present” for your current one).',
      section: 'experience',
    },
    {
      ok: jobs.length > 0 && bullets.length >= 3 * Math.min(jobs.length, 2),
      pass: `${bullets.length} achievement lines in Experience`,
      fix: 'Give your recent jobs at least 3 achievement lines each.',
      section: 'experience',
    },
    {
      ok: share(VERBS) >= 0.6,
      pass: 'Achievements start with action verbs',
      fix: 'Start more lines with verbs like Led, Built, Reduced, Launched.',
      section: 'experience',
    },
    {
      ok: share(/\d/) >= 0.4,
      pass: 'Results are quantified',
      fix: `Add numbers (%, ${r.market === 'ae' ? 'AED' : '₹'}, targets, time saved) to at least 40% of lines.`,
      section: 'experience',
    },
    {
      ok: skills >= 6,
      pass: `${skills} skills listed`,
      fix: 'List at least 6 skills, using the job description’s wording.',
      section: 'skills',
    },
    {
      ok: r.education.some((e) => e.degree || e.school),
      pass: 'Education included',
      fix: 'Add at least one education entry.',
      section: 'education',
    },
    ...(r.market === 'ae'
      ? [
          {
            ok: !!(c.nationality.trim() && c.visa.trim() && c.availability.trim()),
            pass: 'Nationality, visa status and availability shown',
            fix: 'UAE recruiters screen on these first: add your nationality, visa status and availability.',
            section: 'contact' as const,
          },
          {
            ok: c.location.trim().length > 0,
            pass: 'Current location shown',
            fix: 'Add where you are now, e.g. “Dubai, UAE” or “Kochi, India (relocating to UAE)”.',
            section: 'contact' as const,
          },
        ]
      : []),
    { ok: true, pass: 'Single-column layout with standard headings', fix: '', section: null },
  ];
}

export function atsScore(checks: AtsCheck[]): number {
  return Math.round((checks.filter((x) => x.ok).length / checks.length) * 100);
}

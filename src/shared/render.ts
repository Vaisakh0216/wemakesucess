import { HEADINGS, hiringDetails, passportDetails, type Contact, type PhotoShape, type Resume, type SectionKey } from './resume.js';
import { commaHTML, commaPlain, richHTML, richPlain, safeUrl } from './rich.js';
import { csv, esc } from './text.js';

/**
 * Render a resume to semantic HTML. Every template shares this markup and differs
 * only in CSS (see resume.css), so ATS always see the same reading order:
 * name, headline, contact line, then each standard section heading and its content.
 */
/**
 * LinkedIn shows as the word "LinkedIn", linked to the real profile. A plain <a href> keeps
 * the link clickable in the PDF. A value that isn't a web address stays as typed.
 */
export function linkedinHTML(v: string): string {
  const s = v.trim();
  if (!s) return '';
  const href = safeUrl(s);
  return /^https?:\/\//i.test(href) ? `<a href="${esc(href)}">LinkedIn</a>` : esc(s);
}

/** Text with every email or web address in it made clickable; the visible text stays as typed. */
export function linksHTML(v: string): string {
  return v
    .trim()
    .split(/([\s|,;]+)/)
    .map((part) => {
      const href = safeUrl(part);
      return href ? `<a href="${esc(href)}">${esc(part)}</a>` : esc(part);
    })
    .join('');
}

/** Phone numbers as tap-to-call links. A field can hold two ("98… / 97…"); anything else stays as typed. */
export function phoneHTML(v: string): string {
  const s = v.trim();
  let out = '';
  let at = 0;
  for (const m of s.matchAll(/\(?\+?\d[\d\s().-]{5,}\d/g)) {
    // "+44 (0)20 …": the (0) is only dialled inside the country.
    const intl = /^\(?\+/.test(m[0]);
    const digits = (intl ? m[0].replace('(0)', '') : m[0]).replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) continue;
    out += `${esc(s.slice(at, m.index))}<a href="tel:${intl ? '+' : ''}${digits}">${esc(m[0])}</a>`;
    at = m.index + m[0].length;
  }
  return out + esc(s.slice(at));
}

/** Name, headline and contact line: shared by resumes and cover letters. */
export function headerHTML(c: Contact, photoUrl = '', look?: { shape: PhotoShape; size: number }, details: [string, string][][] = []): string {
  const contact = [linksHTML(c.email), phoneHTML(c.phone), phoneHTML(c.phone2), esc(c.location), linkedinHTML(c.linkedin), linksHTML(c.website)]
    .filter(Boolean)
    .join('<span class="sep">|</span>');
  const style = look ? ` style="width:${Math.round(look.size)}px;height:${Math.round(look.size)}px"` : '';
  const photo = photoUrl ? `<img class="photo ph-${look?.shape ?? 'circle'}" src="${esc(photoUrl)}" alt=""${style}>` : '';
  return `<header>${photo}<div class="hd"><h1>${esc(c.name) || 'Your Name'}</h1>${c.title ? `<p class="headline">${esc(c.title)}</p>` : ''}${
    contact ? `<p class="contact">${contact}</p>` : ''
  }${details
    .filter((line) => line.length)
    .map((line) => `<p class="contact details">${line.map(([k, v]) => `${esc(k)}: ${esc(v)}`).join('<span class="sep">|</span>')}</p>`)
    .join('')}</div></header>`;
}

export function resumeHTML(r: Resume): string {
  const names = HEADINGS[r.market] ?? {};
  const sec = (key: SectionKey, title: string, body: string) =>
    body ? `<section data-sec="${key}"><h2>${esc(key === 'custom' ? title : names[key] ?? title)}</h2>${body}</section>` : '';
  const when = (a: string, b: string) => [a, b].filter(Boolean).map(esc).join(' – ');
  // Achievement fields: one list item per line; bold, italic, underline, links and numbered lists allowed.
  const ul = (t: string) => richHTML(t, true);
  const head = (main: string, org: string, loc: string, right: string) =>
    `<div class="row"><div><span class="role">${esc(main)}</span>${org ? `, <span class="org">${esc(org)}</span>` : ''}${
      loc ? `, ${esc(loc)}` : ''
    }</div><div class="when">${right}</div></div>`;

  const exp = r.experience
    .filter((e) => e.role || e.company)
    .map((e) => `<div class="item">${head(e.role, e.company, e.location, when(e.start, e.end))}${ul(e.bullets)}</div>`)
    .join('');
  const edu = r.education
    .filter((e) => e.degree || e.school)
    .map(
      (e) =>
        `<div class="item">${head(e.degree, e.school, e.location, when(e.start, e.end))}${
          richHTML(e.details)
        }</div>`,
    )
    .join('');
  const prj = r.projects
    .filter((p) => p.name)
    .map((p) => `<div class="item">${head(p.name, '', '', esc(p.link))}${ul(p.bullets)}</div>`)
    .join('');
  const vol = r.volunteering
    .filter((e) => e.role || e.company)
    .map((e) => `<div class="item">${head(e.role, e.company, e.location, when(e.start, e.end))}${ul(e.bullets)}</div>`)
    .join('');
  const inline = (items: string[], cls = '') => (items.length ? `<p${cls ? ` class="${cls}"` : ''}>${items.map(esc).join(', ')}</p>` : '');

  const body: Record<SectionKey, () => string> = {
    summary: () => sec('summary', 'Summary', richHTML(r.summary)),
    experience: () => sec('experience', 'Experience', exp),
    education: () => sec('education', 'Education', edu),
    skills: () => sec('skills', 'Skills', commaHTML(r.skills, 'skills')),
    projects: () => sec('projects', 'Projects', prj),
    certifications: () => sec('certifications', 'Certifications', ul(r.certifications)),
    awards: () => sec('awards', 'Awards', ul(r.awards)),
    volunteering: () => sec('volunteering', 'Volunteering', vol),
    languages: () => sec('languages', 'Languages', inline(csv(r.languages))),
    interests: () => sec('interests', 'Interests', inline(csv(r.interests))),
    custom: () =>
      r.custom
        .filter((x) => x.title.trim() && x.body.trim())
        .map((x) => sec('custom', x.title.trim(), ul(x.body)))
        .join('\n'),
  };
  const L = r.layout;
  const sections = L.order.filter((k) => !L.hidden.includes(k)).map((k) => body[k]()).filter(Boolean).join('\n');
  const vars = `--rc:${esc(r.accent)};--fs:${L.fontScale};--sp:${L.spacing}`;

  const photo = L.photoHidden ? '' : r.photo;
  return `<article class="r t-${r.template} f-${r.font}${photo ? ` has-photo photo-${L.photoPos === 'right' ? 'right' : 'left'}` : ''}" style="${vars}">
${headerHTML(r.contact, photo, { shape: L.photoShape, size: L.photoSize }, [hiringDetails(r), passportDetails(r)])}
${sections}
</article>`;
}

/** Plain-text version for pasting into job portal forms. */
export function plainText(r: Resume): string {
  const c = r.contact;
  const out: string[] = [];
  const dates = (a: string, b: string) => [a, b].filter(Boolean).join(' – ');
  const jobs = (title: string, list: Resume['experience']) => {
    const xs = list.filter((e) => e.role || e.company);
    if (!xs.length) return;
    out.push(title);
    for (const e of xs) {
      const d = dates(e.start, e.end);
      out.push([e.role, e.company, e.location].filter(Boolean).join(', ') + (d ? ` (${d})` : ''));
      if (e.bullets.trim()) out.push(richPlain(e.bullets, true));
    }
    out.push('');
  };
  const bullets = (title: string, src: string) => src.trim() && out.push(title, richPlain(src, true), '');
  const inline = (title: string, items: string[]) => items.length && out.push(title, items.join(', '), '');

  out.push(c.name, c.title, [c.email, c.phone, c.phone2, c.location, c.linkedin, c.website].filter(Boolean).join(' | '));
  for (const line of [hiringDetails(r), passportDetails(r)])
    if (line.length) out.push(line.map(([k, v]) => `${k}: ${v}`).join(' | '));
  out.push('');
  const names = HEADINGS[r.market] ?? {};
  const H = (key: SectionKey, fallback: string) => (names[key] ?? fallback).toUpperCase();
  const text: Record<SectionKey, () => void> = {
    summary: () => r.summary.trim() && out.push(H('summary', 'Summary'), richPlain(r.summary), ''),
    experience: () => jobs(H('experience', 'Experience'), r.experience),
    education: () => {
      const edu = r.education.filter((e) => e.degree || e.school);
      if (!edu.length) return;
      out.push('EDUCATION');
      for (const e of edu) {
        const d = dates(e.start, e.end);
        out.push([e.degree, e.school].filter(Boolean).join(', ') + (d ? ` (${d})` : ''));
        if (e.details.trim()) out.push(richPlain(e.details));
      }
      out.push('');
    },
    skills: () => r.skills.trim() && out.push(H('skills', 'Skills'), commaPlain(r.skills), ''),
    projects: () => {
      const prj = r.projects.filter((p) => p.name);
      if (!prj.length) return;
      out.push('PROJECTS');
      for (const p of prj) {
        out.push(p.name + (p.link ? ` (${p.link})` : ''));
        if (p.bullets.trim()) out.push(richPlain(p.bullets, true));
      }
      out.push('');
    },
    certifications: () => bullets('CERTIFICATIONS', r.certifications),
    awards: () => bullets('AWARDS', r.awards),
    volunteering: () => jobs('VOLUNTEERING', r.volunteering),
    languages: () => inline('LANGUAGES', csv(r.languages)),
    interests: () => inline('INTERESTS', csv(r.interests)),
    custom: () => r.custom.filter((x) => x.title.trim()).forEach((x) => bullets(x.title.trim().toUpperCase(), x.body)),
  };
  r.layout.order.filter((k) => !r.layout.hidden.includes(k)).forEach((k) => text[k]());
  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function fileName(r: Resume): string {
  const base = r.contact.name.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '');
  return base ? `${base}_Resume.pdf` : 'Resume.pdf';
}

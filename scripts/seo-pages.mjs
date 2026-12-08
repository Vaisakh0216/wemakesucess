/**
 * Builds the public guide pages (plain HTML, no JavaScript needed) and the sitemap.
 * They give search engines real pages to rank for "AI resume builder", "ATS resume
 * checker", "resume format for freshers" and similar searches, and link into the app.
 *
 *   node scripts/seo-pages.mjs [outDir]   (default: dist, run after vite build)
 *
 * Each page is written to <outDir>/<slug>.html and served at /<slug> (vercel.json cleanUrls).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://www.aibuildcv.com';
const PRICE = '₹299';
const TODAY = new Date().toISOString().slice(0, 10);

/** @typedef {{ h: string, p?: string[], list?: string[], steps?: string[] }} Section */
/** @typedef {{ slug: string, nav: string, title: string, description: string, h1: string, kicker: string, intro: string[], sections: Section[], faq: [string, string][] }} Page */

/** @type {Page[]} */
export const PAGES = [
  {
    slug: 'ai-resume-builder',
    nav: 'AI resume builder',
    title: 'AI Resume Builder for India: Write an ATS-Friendly Resume | aiBuildCV',
    description:
      'Use an AI resume builder to turn rough notes into strong summary lines and achievement bullets, then check your resume against 10 ATS rules. ₹299 once per resume.',
    h1: 'AI resume builder that writes like a recruiter reads',
    kicker: 'AI resume builder',
    intro: [
      'Most people know what they did at work but struggle to say it in a way that gets shortlisted. aiBuildCV is an AI resume builder that turns your rough notes into clear, specific resume lines, then checks the whole resume the way an applicant tracking system (ATS) reads it.',
      'You stay in control. Every line the AI suggests is editable, nothing is sent to an employer, and the final PDF is plain, selectable text that hiring software can read.',
    ],
    sections: [
      {
        h: 'What the AI writes for you',
        list: [
          'A professional summary of 25 to 90 words, written for the job title you are applying for.',
          'Achievement bullets that start with an action verb and include a result, such as “Reduced checkout time by 30% for 2 lakh monthly users”.',
          'Skill suggestions for your role, worded the way job descriptions word them.',
          'Clean-up of an imported CV: drop in an old PDF or Word resume and get an editable, ATS-ready version.',
        ],
      },
      {
        h: 'How it works',
        steps: [
          'Sign in with Google and pick one of four ATS-friendly templates.',
          'Type what you did in your own words. Tap “Improve with AI” to rewrite it as a strong resume line.',
          'Watch the live A4 preview and fix anything the 10-point ATS check flags.',
          `Pay ${PRICE} once to download a text-based PDF, as many times as you like.`,
        ],
      },
      {
        h: 'Why an AI resume still needs an ATS check',
        p: [
          'AI can write a good sentence, but it cannot see your layout. Two-column designs, tables, icons and skill bars often come out scrambled when an ATS turns your resume into text. aiBuildCV keeps every template single-column with standard headings, and its ATS check looks for missing contact details, dates, numbers and skills before you apply.',
        ],
      },
    ],
    faq: [
      ['Is the AI writing included in the price?', `Yes. AI writing help is included with the ${PRICE} resume, with a fair daily limit.`],
      ['Will recruiters know the resume was written with AI?', 'The AI only suggests wording from the facts you give it, and you edit every line. The result reads like a clear, specific resume, not a template.'],
      ['Does it work for freshers?', 'Yes. Freshers can lead with education, projects, internships and certifications, and the AI helps describe projects as achievements.'],
    ],
  },
  {
    slug: 'ats-resume-checker',
    nav: 'ATS resume checker',
    title: 'ATS Resume Checker: 10 Checks Before You Apply | aiBuildCV',
    description:
      'Check your resume against 10 ATS rules: contact details, job title, summary length, dates, achievements, action verbs, numbers, skills, education and layout.',
    h1: 'ATS resume checker: fix what hiring software trips on',
    kicker: 'ATS resume checker',
    intro: [
      'An applicant tracking system (ATS) is the software most companies use to collect and filter applications. It reads your resume as plain text and matches it to the job. If it cannot find your title, dates or skills, a recruiter may never see your application.',
      'aiBuildCV checks your resume live as you type and tells you exactly what to fix, with a pin on the preview showing where.',
    ],
    sections: [
      {
        h: 'The 10 checks',
        list: [
          'Name, a valid email and a phone number are present.',
          'A target job title sits under your name, because an ATS matches on it.',
          'The summary is 25 to 90 words.',
          'Every job has a start and end date (use “Present” for your current role).',
          'Recent jobs have at least three achievement lines each.',
          'Most lines start with action verbs like Led, Built, Reduced or Launched.',
          'At least 40% of lines include a number: %, ₹, users or time saved.',
          'At least six skills, using the job description’s own wording.',
          'At least one education entry.',
          'A single-column layout with standard section headings.',
        ],
      },
      {
        h: 'What makes a resume ATS-friendly',
        p: [
          'Use one column, real text (not images of text), and common headings such as Summary, Experience, Education and Skills. Avoid tables, text boxes, headers and footers for important details, and skill bars or star ratings. Save as a text-based PDF, not a scanned image.',
          'Every aiBuildCV template follows these rules, so the check focuses on your content rather than your design.',
        ],
      },
    ],
    faq: [
      ['Is a high ATS score a guarantee of an interview?', 'No checker can promise that. The checks remove the common reasons a resume is misread or filtered out, so your experience gets a fair look.'],
      ['Can I check a resume I already have?', 'Yes. Import your existing PDF or Word CV, and the check runs on it straight away.'],
      ['Does the PDF work on Naukri and LinkedIn?', 'Yes. The PDF is text-based, and you can also copy plain text for portals that ask you to paste your resume.'],
    ],
  },
  {
    slug: 'resume-templates',
    nav: 'Resume templates',
    title: 'ATS-Friendly Resume Templates (Modern, Classic, Compact, Executive) | aiBuildCV',
    description:
      'Four professional, single-column resume templates that applicant tracking systems read correctly. Change colour and font, switch templates any time, keep your content.',
    h1: 'ATS-friendly resume templates',
    kicker: 'Resume templates',
    intro: [
      'A good resume template looks professional to a person and reads cleanly to software. Every aiBuildCV template is single-column, uses standard headings and real text, and exports to a text-based PDF.',
      'Switch templates whenever you like. Your content stays exactly as you wrote it.',
    ],
    sections: [
      {
        h: 'The templates',
        list: [
          'Modern: colour headings and a clean sans-serif font. Good for graduates and most private-sector roles.',
          'Classic: centred name and traditional rules in a serif font. Good for banking, law and government roles.',
          'Compact: dense spacing that fits one page. Good for students and early-career resumes.',
          'Executive: double rules and a serif font for senior and leadership roles.',
        ],
      },
      {
        h: 'Customise without breaking the ATS',
        p: [
          'Pick an accent colour, a font (Source Sans, Source Serif or IBM Plex), margins and spacing. Add a photo if the employer expects one. Sections can be reordered or hidden, and you can add custom sections for projects, publications or volunteering.',
        ],
      },
    ],
    faq: [
      ['Which resume template is best for ATS?', 'Any single-column template with standard headings. All four aiBuildCV templates are built that way.'],
      ['Is there a one-page resume template?', 'Yes. Compact is designed to fit one page, and the preview shows page breaks exactly as they will print.'],
      ['Can I use these as CV templates?', 'Yes. In India “resume” and “CV” are used for the same document, and every template works for both.'],
    ],
  },
  {
    slug: 'resume-format-for-freshers',
    nav: 'Resume for freshers',
    title: 'Resume Format for Freshers (with Section Order and Tips) | aiBuildCV',
    description:
      'The best resume format for freshers in India: section order, what to write with no work experience, how to describe projects and internships, and an ATS check.',
    h1: 'Resume format for freshers',
    kicker: 'Fresher resume format',
    intro: [
      'As a fresher, your resume has to prove potential rather than experience. The right format puts your strongest evidence first: education, projects, internships, certifications and skills.',
    ],
    sections: [
      {
        h: 'Section order for a fresher resume',
        steps: [
          'Contact details and the job title you want, for example “Graduate Software Engineer”.',
          'A 2 to 3 line summary: your degree, your strongest skill and what you want to do.',
          'Education: degree, college, year and CGPA or percentage if it is strong.',
          'Projects: 2 to 4 projects, each with what you built, the tools you used and a result.',
          'Internships and training, written like jobs with achievement lines.',
          'Skills: technical skills first, then tools, then languages.',
          'Certifications, awards and positions of responsibility.',
        ],
      },
      {
        h: 'How to write projects as achievements',
        p: [
          'Start with a verb and end with a result. “Built a college attendance app in React Native used by 600 students” says more than “Worked on an attendance app”. aiBuildCV’s AI writing help turns rough notes into lines like this.',
        ],
      },
      {
        h: 'Common fresher mistakes',
        list: [
          'An objective that talks about what you want instead of what you offer.',
          'Listing school marks and hobbies above projects.',
          'Two-column designs that an ATS reads in the wrong order.',
          'Running to three pages. One page is right for most freshers.',
        ],
      },
    ],
    faq: [
      ['Should a fresher resume be one page?', 'Yes, in almost all cases. Use the Compact template if you are close to the limit.'],
      ['Do freshers need a summary?', 'A short one helps. Two or three lines with your degree, strongest skill and target role is enough.'],
      ['Should I add a photo?', 'Only if the employer asks for one. Most private-sector employers in India do not need it.'],
    ],
  },
  {
    slug: 'how-to-write-a-resume',
    nav: 'How to write a resume',
    title: 'How to Write a Resume in 2026: Step-by-Step Guide | aiBuildCV',
    description:
      'How to write a resume that gets shortlisted: choose a format, write a summary, turn duties into achievements, match keywords, and pass the ATS. With examples.',
    h1: 'How to write a resume that gets shortlisted',
    kicker: 'Resume writing guide',
    intro: [
      'A recruiter spends seconds on a first read, and software often reads it first. A strong resume is easy for both: clear structure, specific achievements and the same words the job description uses.',
    ],
    sections: [
      {
        h: 'Step by step',
        steps: [
          'Pick a single-column format with standard headings.',
          'Put your target job title under your name.',
          'Write a 25 to 90 word summary: who you are, your strongest skills and one proof point.',
          'List experience in reverse order, with dates for every role.',
          'Write 3 to 5 achievement lines per recent job. Start with a verb and include a number.',
          'Add 6 to 12 skills, using the job description’s wording.',
          'Add education, certifications and projects that support the role.',
          'Check it against the ATS rules, then save as a text-based PDF.',
        ],
      },
      {
        h: 'Turn duties into achievements',
        p: [
          'Duty: “Responsible for handling customer complaints.” Achievement: “Resolved 40+ customer complaints a day and raised CSAT from 78% to 91% in six months.” The second shows scale and impact, and gives the ATS more relevant words to match.',
        ],
      },
      {
        h: 'Tailor it for each job',
        p: [
          'Read the job description and mirror its words for the skills and tools you genuinely have. Move the most relevant achievements to the top. Keep one master resume and make a copy for each application.',
        ],
      },
    ],
    faq: [
      ['How long should a resume be?', 'One page for freshers and early careers, two pages for most experienced professionals.'],
      ['Should I write a resume in first person?', 'Leave out “I”. Start lines with verbs: “Led”, “Built”, “Reduced”.'],
      ['What file format should I send?', 'A text-based PDF, unless the employer asks for Word.'],
    ],
  },
  {
    slug: 'resume-vs-cv',
    nav: 'Resume vs CV',
    title: 'Resume vs CV: What Is the Difference in India? | aiBuildCV',
    description:
      'Resume vs CV explained: length, purpose and when to use each in India, the UK, the US and for academic jobs. Plus which format employers expect.',
    h1: 'Resume vs CV: which one do you need?',
    kicker: 'Resume vs CV',
    intro: [
      'In India, most employers use “resume” and “CV” to mean the same thing: a short summary of your education, skills and experience for a job application. The difference matters more abroad and in academia.',
    ],
    sections: [
      {
        h: 'The short answer',
        list: [
          'Resume: 1 to 2 pages, tailored to one job, focused on relevant achievements.',
          'CV (curriculum vitae): a complete record of your career, often longer, used for academic, research and medical roles.',
          'India and the UK: “CV” usually means the same as a resume.',
          'US and Canada: send a resume for jobs and a CV only for academic or research roles.',
        ],
      },
      {
        h: 'What goes in a detailed CV',
        p: [
          'A full CV adds publications, conferences, research, teaching, grants and awards to the usual sections. In aiBuildCV you can add these as custom sections and keep the same ATS-friendly layout.',
        ],
      },
    ],
    faq: [
      ['Is a CV longer than a resume?', 'Usually. An academic CV can run several pages; a job resume is one or two.'],
      ['Can one tool make both?', 'Yes. aiBuildCV makes short resumes and detailed CVs from the same editor.'],
    ],
  },
  {
    slug: 'cv-maker',
    nav: 'CV maker',
    title: 'Online CV Maker with AI and ATS Check | aiBuildCV',
    description:
      'Make a professional CV online in minutes: ATS-friendly CV templates, AI writing help, import an old CV from PDF or Word, and download a text-based PDF.',
    h1: 'Online CV maker with AI writing help',
    kicker: 'CV maker',
    intro: [
      'aiBuildCV is an online CV maker built for applicant tracking systems. Pick a template, fill in guided sections with tips for each, and download a clean, text-based PDF.',
    ],
    sections: [
      {
        h: 'Everything in one place',
        list: [
          'Four ATS-friendly CV templates with colour and font options.',
          'AI writing help for your summary and achievements.',
          'Import an old CV from PDF or Word.',
          'A live A4 preview with real page breaks.',
          'A 10-point ATS check with exact fixes.',
          `${PRICE} once per CV, unlimited downloads, no subscription.`,
        ],
      },
      {
        h: 'Made for Indian job portals',
        p: [
          'Upload the PDF to Naukri, LinkedIn, Indeed, Foundit and company career sites, or copy plain text into forms that ask you to type your CV in. Prices are in rupees and you can pay by UPI, card, netbanking or wallet.',
        ],
      },
    ],
    faq: [
      ['Is it a subscription?', `No. You pay ${PRICE} once per CV and download it as many times as you like.`],
      ['Where is my CV saved?', 'In My Documents, in your account, so you can edit it from any device.'],
    ],
  },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

const MARK = `<svg class="mark" width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#d1202f"/><path d="M9 6h9l5.5 5.5V25a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 25V7.5A1.5 1.5 0 0 1 9 6z" fill="#fff"/><path d="M18 6v4.5a1 1 0 0 0 1 1h4.5z" fill="#d1202f" opacity=".28"/><path d="M10.8 15.2h6.4M10.8 18.6h4.6M10.8 22h5.4" stroke="#d1202f" stroke-width="1.7" stroke-linecap="round"/><path d="M21.3 15.6c.35 2.05 1.1 2.8 3.15 3.15-2.05.35-2.8 1.1-3.15 3.15-.35-2.05-1.1-2.8-3.15-3.15 2.05-.35 2.8-1.1 3.15-3.15z" fill="#f5a524"/></svg>`;

const CSS = `:root{--bg:#fff;--panel:#f7f7f8;--fg:#17171c;--muted:#5d5d68;--line:#e6e6ea;--accent:#d1202f}
@media (prefers-color-scheme:dark){:root{--bg:#121216;--panel:#1b1b21;--fg:#f2f2f5;--muted:#a3a3ae;--line:#2c2c34;--accent:#ff5a63}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 'Inter',system-ui,sans-serif}
a{color:var(--accent)}.wrap{max-width:820px;margin:0 auto;padding:0 16px}
header{border-bottom:1px solid var(--line)}header .wrap{max-width:1100px;display:flex;align-items:center;gap:16px;min-height:64px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:9px;text-decoration:none;color:var(--fg);font:800 20px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:-.01em}.brand b{color:var(--accent)}
nav{display:flex;gap:14px;flex-wrap:wrap;font-size:14px;margin-left:auto}nav a{color:var(--muted);text-decoration:none}nav a:hover{color:var(--fg)}
.cta{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px}
.crumbs{font-size:13px;color:var(--muted);margin:24px 0 0}.crumbs a{color:var(--muted)}
.kicker{margin:28px 0 6px;font-weight:700;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
h1{font:800 clamp(30px,5.4vw,46px)/1.1 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:-.03em;margin:0 0 18px}
h2{font:800 26px/1.2 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:-.02em;margin:40px 0 10px}h3{font-size:17px;margin:18px 0 4px}
.lead{font-size:18px;color:var(--muted)}li{margin:6px 0}
.box{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:24px;margin:40px 0;text-align:center}
.box p{margin:0 0 14px}details{border-bottom:1px solid var(--line);padding:12px 0}summary{cursor:pointer;font-weight:600}
footer{border-top:1px solid var(--line);margin-top:56px;padding:28px 0;font-size:14px;color:var(--muted)}footer .wrap{max-width:1100px}
footer ul{list-style:none;padding:0;margin:8px 0 16px;display:flex;flex-wrap:wrap;gap:8px 18px}footer a{color:var(--muted)}`;

const navLinks = ['ai-resume-builder', 'resume-templates', 'ats-resume-checker', 'how-to-write-a-resume']
  .map((s) => PAGES.find((p) => p.slug === s))
  .map((p) => `<a href="/${p.slug}">${esc(p.nav)}</a>`)
  .join('');

function section(s) {
  let out = `<h2>${esc(s.h)}</h2>`;
  for (const para of s.p ?? []) out += `<p>${esc(para)}</p>`;
  if (s.list) out += `<ul>${s.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (s.steps) out += `<ol>${s.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
  return out;
}

/** @param {Page} page */
export function pageHTML(page) {
  const url = `${SITE}/${page.slug}`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${url}#page`,
        url,
        name: page.title,
        description: page.description,
        inLanguage: 'en-IN',
        dateModified: TODAY,
        isPartOf: { '@id': `${SITE}/#website` },
        publisher: { '@id': `${SITE}/#org` },
        primaryImageOfPage: `${SITE}/og-image.png`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'aiBuildCV', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: page.nav, item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: page.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      },
    ],
  };
  const others = PAGES.filter((p) => p.slug !== page.slug);
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="aiBuildCV">
<meta property="og:locale" content="en_IN">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#d1202f">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-96.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Plus+Jakarta+Sans:wght@700;800&display=swap">
<style>${CSS}</style>
<script type="application/ld+json">${json(ld)}</script>
</head>
<body>
<header><div class="wrap"><a class="brand" href="/" aria-label="aiBuildCV home">${MARK}<span><b>ai</b>BuildCV</span></a><nav aria-label="Guides">${navLinks}</nav></div></header>
<main class="wrap">
<p class="crumbs"><a href="/">aiBuildCV</a> › ${esc(page.nav)}</p>
<p class="kicker">${esc(page.kicker)}</p>
<h1>${esc(page.h1)}</h1>
${page.intro.map((p, i) => `<p${i ? '' : ' class="lead"'}>${esc(p)}</p>`).join('\n')}
<p><a class="cta" href="/new">Create my resume</a></p>
${page.sections.map(section).join('\n')}
<h2>Questions</h2>
${page.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
<div class="box"><p><strong>Build your ATS-friendly resume now.</strong><br>AI writing help, a live preview and a 10-point ATS check. ${PRICE} once, only when you download.</p><a class="cta" href="/new">Create my resume</a></div>
<h2>More guides</h2>
<ul>${others.map((p) => `<li><a href="/${p.slug}">${esc(p.h1)}</a></li>`).join('')}</ul>
</main>
<footer><div class="wrap"><strong>aiBuildCV</strong>: AI resume builder and ATS-friendly CV maker.
<ul>${PAGES.map((p) => `<li><a href="/${p.slug}">${esc(p.nav)}</a></li>`).join('')}<li><a href="/">Home</a></li></ul>
© ${new Date().getFullYear()} aiBuildCV</div></footer>
</body>
</html>
`;
}

export function sitemapXML() {
  const urls = [
    { loc: `${SITE}/`, priority: '1.0', freq: 'weekly' },
    ...PAGES.map((p) => ({ loc: `${SITE}/${p.slug}`, priority: '0.8', freq: 'monthly' })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${TODAY}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.priority}</priority></url>`).join('\n')}
</urlset>
`;
}

export function build(outDir) {
  mkdirSync(outDir, { recursive: true });
  for (const p of PAGES) writeFileSync(join(outDir, `${p.slug}.html`), pageHTML(p));
  writeFileSync(join(outDir, 'sitemap.xml'), sitemapXML());
  return PAGES.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = build(process.argv[2] ?? 'dist');
  console.log(`Wrote ${n} guide pages and sitemap.xml`);
}

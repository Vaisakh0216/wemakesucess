/** Resume data model, shared by the web app and the server-side PDF renderer. */

export type TemplateId =
  | 'modern'
  | 'classic'
  | 'compact'
  | 'executive'
  | 'horizon'
  | 'atlas'
  | 'metro'
  | 'summit'
  | 'crisp';
export type FontId = 'sans' | 'serif' | 'plex';

export interface Contact {
  name: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  website: string;
}
export interface Experience {
  role: string;
  company: string;
  location: string;
  start: string;
  end: string;
  /** One achievement per line. */
  bullets: string;
}
export interface Education {
  degree: string;
  school: string;
  location: string;
  start: string;
  end: string;
  details: string;
}
export interface Project {
  name: string;
  link: string;
  bullets: string;
}

export interface CustomSection {
  title: string;
  /** One line per bullet. */
  body: string;
}

export type SectionKey =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'certifications'
  | 'awards'
  | 'volunteering'
  | 'languages'
  | 'interests'
  | 'custom';

export const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: 'summary', label: 'Summary' },
  { key: 'experience', label: 'Experience' },
  { key: 'education', label: 'Education' },
  { key: 'skills', label: 'Skills' },
  { key: 'projects', label: 'Projects' },
  { key: 'certifications', label: 'Certifications' },
  { key: 'awards', label: 'Awards' },
  { key: 'volunteering', label: 'Volunteering' },
  { key: 'languages', label: 'Languages' },
  { key: 'interests', label: 'Interests' },
  { key: 'custom', label: 'Custom sections' },
];

export interface Layout {
  /** Section order; sections not listed follow in default order. */
  order: SectionKey[];
  hidden: SectionKey[];
  /** Page margin in millimetres. */
  margin: number;
  /** Multiplier for vertical space between sections and items. */
  spacing: number;
  /** Multiplier for all font sizes. */
  fontScale: number;
}

export const DEFAULT_LAYOUT: Layout = {
  order: SECTIONS.map((x) => x.key),
  hidden: [],
  margin: 14,
  spacing: 1,
  fontScale: 1,
};
export const LIMITS = {
  margin: [8, 22] as const,
  spacing: [0.6, 1.4] as const,
  fontScale: [0.85, 1.15] as const,
};

export interface Resume {
  template: TemplateId;
  accent: string;
  font: FontId;
  contact: Contact;
  summary: string;
  experience: Experience[];
  education: Education[];
  /** Comma or newline separated. */
  skills: string;
  projects: Project[];
  /** One per line. */
  certifications: string;
  /** Comma separated. */
  languages: string;
  /** One per line. */
  awards: string;
  volunteering: Experience[];
  /** Comma separated. */
  interests: string;
  custom: CustomSection[];
  /** Optional photo as a small JPEG data URL, or ''. */
  photo: string;
  layout: Layout;
}

export type ListKey = 'experience' | 'education' | 'projects' | 'volunteering' | 'custom';

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  desc: string;
  font: FontId;
  tags: string[];
  /** Two columns: main sections, then a sidebar. Both are in reading order in the HTML. */
  columns?: boolean;
  /** Skills, languages and interests shown as tags (still one real text item each). */
  chips?: boolean;
  /** Small contact icons, drawn in CSS so they never reach the text layer. */
  icons?: boolean;
}

export const TEMPLATES: TemplateMeta[] = [
  { id: 'modern', name: 'Modern', desc: 'Colour headings, clean sans', font: 'sans', tags: ['Modern', 'Simple', 'Graduate'] },
  { id: 'classic', name: 'Classic', desc: 'Centred, traditional rules', font: 'serif', tags: ['Traditional', 'Professional'] },
  { id: 'compact', name: 'Compact', desc: 'Dense, fits one page', font: 'plex', tags: ['One-page', 'Student', 'Simple'] },
  { id: 'executive', name: 'Executive', desc: 'Senior roles, double rule', font: 'serif', tags: ['Professional', 'Senior'] },
  {
    id: 'horizon',
    name: 'Horizon',
    desc: 'Dark header band, two columns',
    font: 'sans',
    tags: ['Modern', 'Two-column', 'Creative', 'Photo'],
    columns: true,
    chips: true,
    icons: true,
  },
  {
    id: 'atlas',
    name: 'Atlas',
    desc: 'Tinted sidebar on the left',
    font: 'plex',
    tags: ['Modern', 'Two-column', 'Photo'],
    columns: true,
    chips: true,
    icons: true,
  },
  {
    id: 'metro',
    name: 'Metro',
    desc: 'Colour band, timeline, one column',
    font: 'sans',
    tags: ['Modern', 'Creative', 'Graduate', 'Photo'],
    chips: true,
    icons: true,
  },
  {
    id: 'summit',
    name: 'Summit',
    desc: 'Centred serif, right sidebar',
    font: 'serif',
    tags: ['Professional', 'Two-column', 'Senior'],
    columns: true,
    chips: true,
    icons: true,
  },
  {
    id: 'crisp',
    name: 'Crisp',
    desc: 'Bold name, accent bars, one column',
    font: 'plex',
    tags: ['Simple', 'Professional', 'Student'],
    chips: true,
    icons: true,
  },
];

export const templateMeta = (id: TemplateId): TemplateMeta => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** Sections that go in the sidebar of a two-column template. */
export const SIDEBAR: SectionKey[] = ['skills', 'languages', 'certifications', 'awards', 'interests'];

export const TEMPLATE_FILTERS = [
  'All',
  'Modern',
  'Simple',
  'Professional',
  'Two-column',
  'Creative',
  'Photo',
  'Traditional',
  'One-page',
  'Student',
  'Graduate',
  'Senior',
];

export const ACCENTS = ['#1f3a68', '#0f6b6b', '#7a2338', '#2f2f2f', '#3b3f99', '#8a4b0f', '#1d6b3a', '#5b2a86', '#a1312b', '#0b5e8a'];

export const FONTS: { id: FontId; name: string }[] = [
  { id: 'sans', name: 'Source Sans' },
  { id: 'serif', name: 'Source Serif' },
  { id: 'plex', name: 'IBM Plex' },
];

export const BLANK: { experience: Experience; education: Education; projects: Project; volunteering: Experience; custom: CustomSection } = {
  experience: { role: '', company: '', location: '', start: '', end: '', bullets: '' },
  education: { degree: '', school: '', location: '', start: '', end: '', details: '' },
  projects: { name: '', link: '', bullets: '' },
  volunteering: { role: '', company: '', location: '', start: '', end: '', bullets: '' },
  custom: { title: '', body: '' },
};

export const SAMPLE: Resume = {
  template: 'modern',
  accent: '#1f3a68',
  font: 'sans',
  contact: {
    name: 'Ananya Krishnan',
    title: 'Senior Software Engineer',
    email: 'ananya.k@example.com',
    phone: '+91 98450 12345',
    location: 'Bengaluru, Karnataka',
    linkedin: 'linkedin.com/in/ananya-k-example',
    website: '',
  },
  summary:
    'Backend engineer with 6 years of experience building payment and logistics platforms in Java and Go. Led the rebuild of a checkout service handling 2M orders a month and cut p95 latency by 40%. Looking for a senior or lead role in fintech.',
  experience: [
    {
      role: 'Senior Software Engineer',
      company: 'Kiranakart Technologies',
      location: 'Bengaluru',
      start: 'Apr 2022',
      end: 'Present',
      bullets:
        'Led a team of 5 to rebuild the checkout service in Go, reducing p95 latency from 820 ms to 490 ms\nDesigned UPI and card payment retries that recovered ₹1.2 Cr in failed orders per quarter\nIntroduced contract testing across 14 services, cutting release rollbacks by 60%',
    },
    {
      role: 'Software Engineer',
      company: 'Routewise Logistics',
      location: 'Pune',
      start: 'Jul 2019',
      end: 'Mar 2022',
      bullets:
        'Built a route-optimisation API in Java and Spring Boot used by 3,000 delivery partners daily\nMigrated order data from MySQL to PostgreSQL with zero downtime\nMentored 4 interns, 3 of whom joined full time',
    },
  ],
  education: [
    {
      degree: 'B.Tech, Computer Science and Engineering',
      school: 'National Institute of Technology, Calicut',
      location: 'Kozhikode',
      start: '2015',
      end: '2019',
      details: 'CGPA 8.6 / 10',
    },
  ],
  skills:
    'Java, Go, Spring Boot, PostgreSQL, Redis, Kafka, AWS, Docker, Kubernetes, REST APIs, System Design, Payments (UPI, cards)',
  projects: [
    {
      name: 'Open-source GST invoice generator',
      link: 'github.com/example/gst-invoice',
      bullets: 'CLI and library that produces GST-compliant invoices; 900+ GitHub stars',
    },
  ],
  certifications: 'AWS Certified Solutions Architect – Associate (2023)',
  languages: 'English, Malayalam, Hindi, Kannada',
  awards: '',
  volunteering: [],
  interests: '',
  custom: [],
  photo: '',
  layout: DEFAULT_LAYOUT,
};

export const cloneResume = (r: Resume): Resume => JSON.parse(JSON.stringify(r));

const HEX = /^#[0-9a-f]{6}$/i;
const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * Coerce untrusted input (localStorage, request bodies) into a valid Resume.
 * Unknown fields are dropped and every string is length-capped.
 */
export function normalizeResume(input: unknown): Resume {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, any>;
  const c = (o.contact && typeof o.contact === 'object' ? o.contact : {}) as Record<string, unknown>;
  const list = <T extends object>(v: unknown, blank: T, max = 20): T[] =>
    (Array.isArray(v) ? v.slice(0, max) : []).map((x) => {
      const src = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      const out = { ...blank } as Record<string, string>;
      for (const k of Object.keys(blank)) out[k] = str(src[k]);
      return out as T;
    });
  return {
    template: TEMPLATES.some((t) => t.id === o.template) ? o.template : 'modern',
    accent: typeof o.accent === 'string' && HEX.test(o.accent) ? o.accent : ACCENTS[0],
    font: FONTS.some((f) => f.id === o.font) ? o.font : 'sans',
    contact: {
      name: str(c.name, 200),
      title: str(c.title, 200),
      email: str(c.email, 200),
      phone: str(c.phone, 50),
      location: str(c.location, 200),
      linkedin: str(c.linkedin, 300),
      website: str(c.website, 300),
    },
    summary: str(o.summary),
    experience: list(o.experience, BLANK.experience),
    education: list(o.education, BLANK.education),
    skills: str(o.skills),
    projects: list(o.projects, BLANK.projects),
    certifications: str(o.certifications),
    languages: str(o.languages, 500),
    awards: str(o.awards),
    volunteering: list(o.volunteering, BLANK.volunteering, 10),
    interests: str(o.interests, 500),
    custom: list(o.custom, BLANK.custom, 5),
    photo: typeof o.photo === 'string' && PHOTO.test(o.photo) && o.photo.length <= MAX_PHOTO ? o.photo : '',
    layout: normalizeLayout(o.layout),
  };
}

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** About 150 KB of base64; the editor downscales photos well below this. */
export const MAX_PHOTO = 200_000;

const clamp = (v: unknown, [lo, hi]: readonly [number, number], d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

export function normalizeLayout(input: unknown): Layout {
  const l = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const keys = SECTIONS.map((x) => x.key);
  const valid = (v: unknown): SectionKey[] =>
    Array.isArray(v) ? [...new Set(v.filter((k): k is SectionKey => keys.includes(k as SectionKey)))] : [];
  const order = valid(l.order);
  return {
    order: [...order, ...keys.filter((k) => !order.includes(k))],
    hidden: valid(l.hidden),
    margin: clamp(l.margin, LIMITS.margin, DEFAULT_LAYOUT.margin),
    spacing: clamp(l.spacing, LIMITS.spacing, DEFAULT_LAYOUT.spacing),
    fontScale: clamp(l.fontScale, LIMITS.fontScale, DEFAULT_LAYOUT.fontScale),
  };
}

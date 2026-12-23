/** Resume data model, shared by the web app and the server-side PDF renderer. */

export type TemplateId = 'modern' | 'classic' | 'compact' | 'executive';
export type FontId = 'sans' | 'serif' | 'plex';
/** Job market the resume targets. One ATS engine; the market only changes hiring details, headings and guidance. */
export type MarketId = 'in' | 'ae';

export const MARKETS: { id: MarketId; name: string; flag: string; places: string }[] = [
  { id: 'in', name: 'India', flag: '🇮🇳', places: 'Bengaluru, Mumbai, Delhi, Kochi and more' },
  { id: 'ae', name: 'UAE', flag: '🇦🇪', places: 'Dubai, Abu Dhabi, Sharjah, Ajman and more' },
];
export const isMarket = (v: unknown): v is MarketId => v === 'in' || v === 'ae';

export interface Contact {
  name: string;
  title: string;
  email: string;
  phone: string;
  /** Optional second number, shown next to the first only when filled. */
  phone2: string;
  location: string;
  linkedin: string;
  website: string;
  /** UAE hiring details: shown under the contact line on UAE resumes only, each only when filled. */
  nationality: string;
  visa: string;
  /** Notice period or joining availability, e.g. "Immediate" or "30 days". */
  availability: string;
  /** Driving licence, e.g. "UAE (light vehicle)". */
  licence: string;
  /** Passport details: optional, on their own line under the UAE hiring details. Dates are free text. */
  passportNo: string;
  passportIssued: string;
  passportPlace: string;
  passportExpiry: string;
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
  /** Shape of the optional photo. */
  photoShape: PhotoShape;
  /** Photo width and height in CSS px on the A4 page. */
  photoSize: number;
  /** Which side of the name the photo sits on. UAE resumes default to the right. */
  photoPos: PhotoPos;
  /** Keep the photo saved but leave it off the page, for a photo-free version. */
  photoHidden: boolean;
}

export type PhotoShape = 'circle' | 'rounded' | 'square';
export type PhotoPos = 'left' | 'right';
export const PHOTO_POSITIONS: { id: PhotoPos; name: string }[] = [
  { id: 'left', name: 'Left' },
  { id: 'right', name: 'Right' },
];
/** Default photo side per market: India keeps the left, UAE CVs usually show it on the right. */
export const defaultPhotoPos = (m: MarketId): PhotoPos => (m === 'ae' ? 'right' : 'left');
export const PHOTO_SHAPES: { id: PhotoShape; name: string }[] = [
  { id: 'circle', name: 'Circle' },
  { id: 'rounded', name: 'Rounded' },
  { id: 'square', name: 'Square' },
];
export const PHOTO_SIZES: { px: number; name: string }[] = [
  { px: 68, name: 'Small' },
  { px: 84, name: 'Medium' },
  { px: 104, name: 'Large' },
];

export const DEFAULT_LAYOUT: Layout = {
  order: SECTIONS.map((x) => x.key),
  hidden: [],
  margin: 14,
  spacing: 1,
  fontScale: 1,
  photoShape: 'circle',
  photoSize: 84,
  photoPos: 'left',
  photoHidden: false,
};
export const LIMITS = {
  margin: [8, 22] as const,
  spacing: [0.6, 1.4] as const,
  fontScale: [0.85, 1.15] as const,
  photoSize: [56, 120] as const,
};

export interface Resume {
  /** Target job market; 'in' (India) unless the person chose the UAE. */
  market: MarketId;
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

export const TEMPLATES: { id: TemplateId; name: string; desc: string; font: FontId; tags: string[] }[] = [
  { id: 'modern', name: 'Modern', desc: 'Colour headings, clean sans', font: 'sans', tags: ['Modern', 'Simple', 'Graduate'] },
  { id: 'classic', name: 'Classic', desc: 'Centred, traditional rules', font: 'serif', tags: ['Traditional', 'Professional'] },
  { id: 'compact', name: 'Compact', desc: 'Dense, fits one page', font: 'plex', tags: ['One-page', 'Student', 'Simple'] },
  { id: 'executive', name: 'Executive', desc: 'Senior roles, double rule', font: 'serif', tags: ['Professional', 'Senior'] },
];

export const TEMPLATE_FILTERS = ['All', 'Modern', 'Simple', 'Professional', 'Traditional', 'One-page', 'Student', 'Graduate', 'Senior'];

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

export const NO_PASSPORT = { passportNo: '', passportIssued: '', passportPlace: '', passportExpiry: '' };
/** Empty UAE hiring details, for contacts built elsewhere (cover letters, imports). */
export const NO_HIRING = { nationality: '', visa: '', availability: '', licence: '', ...NO_PASSPORT };

export const SAMPLE: Resume = {
  market: 'in',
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
    phone2: '',
    website: '',
    ...NO_HIRING,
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

/** Example resume for UAE job seekers: hiring details up top, sales targets and UAE exposure in the bullets. */
export const SAMPLE_AE: Resume = {
  ...SAMPLE,
  market: 'ae',
  layout: { ...DEFAULT_LAYOUT, photoPos: 'right' },
  contact: {
    name: 'Arjun Menon',
    title: 'Retail Sales Executive',
    email: 'arjun.menon@example.com',
    phone: '+971 50 123 4567',
    phone2: '+91 98470 12345',
    location: 'Dubai, UAE',
    linkedin: 'linkedin.com/in/arjun-menon-example',
    website: '',
    nationality: 'Indian',
    visa: 'Visit visa (valid till Mar 2027)',
    availability: 'Immediate',
    licence: '',
    ...NO_PASSPORT,
  },
  summary:
    'Retail Sales Executive with 4 years of experience in consumer electronics and showroom sales across Dubai and Kochi. Skilled in customer engagement, product demonstrations, upselling and POS, and consistently above monthly sales targets. Currently based in Dubai on a visit visa and available to join immediately.',
  experience: [
    {
      role: 'Sales Executive',
      company: 'Gulf Digital Electronics LLC',
      location: 'Dubai, UAE',
      start: 'Jan 2024',
      end: 'Present',
      bullets:
        'Achieved 112% of the monthly sales target on average across 2024, ranking in the top 3 of 18 executives\nGrew accessory attach rate from 18% to 31% through product demonstrations and bundle offers\nHandled 40+ walk-in customers a day in English, Hindi and Malayalam, keeping a 4.8 / 5 store rating\nProcessed sales and returns on the POS system and supported monthly stock counts with zero variance',
    },
    {
      role: 'Showroom Sales Associate',
      company: 'Malabar Home Appliances',
      location: 'Kochi, India',
      start: 'Jun 2021',
      end: 'Dec 2023',
      bullets:
        'Sold ₹1.8 Cr of home appliances in 2023 and won Salesperson of the Quarter twice\nOpened 220+ EMI and extended-warranty plans, the highest in the showroom\nTrained 5 new associates on product knowledge and billing',
    },
  ],
  education: [
    {
      degree: 'Bachelor of Commerce (B.Com)',
      school: 'Mahatma Gandhi University',
      location: 'Kerala, India',
      start: '2018',
      end: '2021',
      details: '',
    },
  ],
  skills:
    'Retail Sales, Customer Service, Product Demonstration, Upselling, Cross-selling, POS, Inventory Management, CRM, Visual Merchandising, Target Achievement, MS Excel',
  projects: [],
  certifications: 'Customer Service Excellence Training (2024)',
  languages: 'English (Professional), Hindi (Fluent), Malayalam (Native), Arabic (Basic)',
};

export const sampleFor = (m: MarketId): Resume => (m === 'ae' ? SAMPLE_AE : SAMPLE);
/** True while the name is still one of the example resumes' names. */
export const isSampleName = (name: string) => [SAMPLE.contact.name, SAMPLE_AE.contact.name].includes(name.trim());

/** Section headings per market. UAE recruiters expect "Work Experience", "Core Skills" and so on; both sets are standard ATS headings. */
export const HEADINGS: Record<MarketId, Partial<Record<SectionKey, string>>> = {
  in: {},
  ae: { summary: 'Professional Summary', experience: 'Work Experience', skills: 'Core Skills' },
};

/** "Nationality: Indian", "Visa: …" pairs for the UAE details line, only those filled in. */
export function hiringDetails(r: Pick<Resume, 'market' | 'contact'>): [string, string][] {
  if (r.market !== 'ae') return [];
  const c = r.contact;
  const out: [string, string][] = [
    ['Nationality', c.nationality],
    ['Visa', c.visa],
    ['Availability', c.availability],
    ['Driving licence', c.licence],
  ];
  return filled(out);
}

/** Passport details for the line below the hiring details. UAE resumes only, only those filled in. */
export function passportDetails(r: Pick<Resume, 'market' | 'contact'>): [string, string][] {
  if (r.market !== 'ae') return [];
  const c = r.contact;
  return filled([
    ['Passport No', c.passportNo],
    ['Passport issued', [c.passportIssued, c.passportPlace].map((x) => x.trim()).filter(Boolean).join(', ')],
    ['Passport expiry', c.passportExpiry],
  ]);
}

/** True when any passport detail is typed in, whatever the market. */
export const hasPassport = (r: Pick<Resume, 'contact'>) =>
  (Object.keys(NO_PASSPORT) as (keyof typeof NO_PASSPORT)[]).some((k) => r.contact[k]?.trim());

const filled = (pairs: [string, string][]) => pairs.map(([k, v]): [string, string] => [k, v.trim()]).filter(([, v]) => v);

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
  const market: MarketId = isMarket(o.market) ? o.market : 'in';
  return {
    market,
    template: TEMPLATES.some((t) => t.id === o.template) ? o.template : 'modern',
    accent: typeof o.accent === 'string' && HEX.test(o.accent) ? o.accent : ACCENTS[0],
    font: FONTS.some((f) => f.id === o.font) ? o.font : 'sans',
    contact: {
      name: str(c.name, 200),
      title: str(c.title, 200),
      email: str(c.email, 200),
      phone: str(c.phone, 50),
      phone2: str(c.phone2, 50),
      location: str(c.location, 200),
      linkedin: str(c.linkedin, 300),
      website: str(c.website, 300),
      nationality: str(c.nationality, 80),
      visa: str(c.visa, 120),
      availability: str(c.availability, 80),
      licence: str(c.licence, 80),
      passportNo: str(c.passportNo, 40),
      passportIssued: str(c.passportIssued, 40),
      passportPlace: str(c.passportPlace, 80),
      passportExpiry: str(c.passportExpiry, 40),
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
    layout: normalizeLayout(o.layout, market),
  };
}

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** About 150 KB of base64; the editor downscales photos well below this. */
export const MAX_PHOTO = 200_000;

const clamp = (v: unknown, [lo, hi]: readonly [number, number], d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

export function normalizeLayout(input: unknown, market: MarketId = 'in'): Layout {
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
    photoShape: PHOTO_SHAPES.some((s) => s.id === l.photoShape) ? (l.photoShape as PhotoShape) : DEFAULT_LAYOUT.photoShape,
    photoSize: Math.round(clamp(l.photoSize, LIMITS.photoSize, DEFAULT_LAYOUT.photoSize)),
    photoPos: l.photoPos === 'left' || l.photoPos === 'right' ? l.photoPos : defaultPhotoPos(market),
    photoHidden: l.photoHidden === true,
  };
}

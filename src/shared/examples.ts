import { DEFAULT_LAYOUT, NO_HIRING, SAMPLE, SAMPLE_AE, type MarketId, type Resume, type TemplateId } from './resume';

/*
 * Finished example resumes for the landing page carousel. These are made-up people
 * (example.com emails, dummy phone numbers), never customers' resumes, and the
 * carousel labels them as examples.
 */

export interface Example {
  id: string;
  /** Who it is for, shown under the card, e.g. "Fresher · Accounts". */
  label: string;
  resume: Resume;
}

const base = (market: MarketId, template: TemplateId, accent: string, font: Resume['font']): Resume => ({
  ...(market === 'ae' ? SAMPLE_AE : SAMPLE),
  market,
  template,
  accent,
  font,
  projects: [],
  certifications: '',
  awards: '',
  volunteering: [],
  interests: '',
  custom: [],
  photo: '',
  layout: market === 'ae' ? { ...DEFAULT_LAYOUT, photoPos: 'right' } : DEFAULT_LAYOUT,
});

const contact = (c: Partial<Resume['contact']> & { name: string; title: string; location: string }): Resume['contact'] => ({
  email: c.name.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.com',
  phone: '+91 98450 12345',
  phone2: '',
  linkedin: '',
  website: '',
  ...NO_HIRING,
  ...c,
});

const INDIA: Example[] = [
  {
    id: 'fresher-accounts',
    label: 'Fresher · Accounts',
    resume: {
      ...base('in', 'compact', '#0f6b6b', 'plex'),
      contact: contact({ name: 'Sneha Pillai', title: 'Accounts Executive (Fresher)', location: 'Thrissur, Kerala' }),
      summary:
        'Commerce graduate with hands-on Tally Prime and GST filing experience from a 6-month internship at a CA firm. Accurate with numbers, quick with Excel and looking for an entry-level accounts role.',
      experience: [
        {
          role: 'Accounts Intern',
          company: 'Menon & Associates, Chartered Accountants',
          location: 'Thrissur',
          start: 'Jul 2025',
          end: 'Dec 2025',
          bullets:
            'Recorded 1,500+ purchase and sales vouchers in Tally Prime for 12 client businesses\nPrepared GSTR-1 and GSTR-3B working files and reconciled input tax credit with GSTR-2B\nBuilt an Excel tracker for TDS deductions that cut month-end checking time by half',
        },
      ],
      education: [
        { degree: 'Bachelor of Commerce (B.Com), Finance', school: 'St. Thomas College', location: 'Thrissur', start: '2022', end: '2025', details: '78%' },
      ],
      skills: 'Tally Prime, GST Returns, TDS, Bank Reconciliation, MS Excel (VLOOKUP, Pivot Tables), Accounts Payable, Accounts Receivable',
      certifications: 'Tally Prime with GST, Tally Education (2025)',
      languages: 'English, Malayalam, Hindi',
    },
  },
  {
    id: 'staff-nurse',
    label: 'Staff Nurse · 3 years',
    resume: {
      ...base('in', 'classic', '#1d6b3a', 'serif'),
      contact: contact({ name: 'Merin Joseph', title: 'Staff Nurse, ICU', location: 'Kottayam, Kerala' }),
      summary:
        'Registered nurse with 3 years in a 20-bed medical ICU. Confident with ventilated patients, infusion pumps and emergency response, and known for clear handovers and family communication.',
      experience: [
        {
          role: 'Staff Nurse, Medical ICU',
          company: 'Caritas Hospital',
          location: 'Kottayam',
          start: 'Jun 2023',
          end: 'Present',
          bullets:
            'Care for 2 to 3 critically ill patients per shift, including ventilated and post-operative patients\nCut medication charting errors on the unit by 30% by introducing a double-check at shift handover\nTrained 8 new nurses on ICU protocols, infection control and documentation',
        },
      ],
      education: [
        { degree: 'B.Sc Nursing', school: 'College of Nursing, Kottayam', location: 'Kottayam', start: '2019', end: '2023', details: 'Registered with Kerala Nurses and Midwives Council' },
      ],
      skills: 'Critical Care, Ventilator Management, IV Cannulation, BLS and ACLS, Patient Assessment, Infection Control, Electronic Medical Records',
      certifications: 'BLS and ACLS, American Heart Association (2025)',
      languages: 'English, Malayalam, Hindi',
    },
  },
  {
    id: 'sales-executive',
    label: 'Sales · 4 years',
    resume: {
      ...base('in', 'modern', '#a1312b', 'sans'),
      contact: contact({ name: 'Rahul Verma', title: 'Business Development Executive', location: 'Pune, Maharashtra' }),
      summary:
        'B2B sales professional with 4 years selling software subscriptions to small and mid-sized businesses. Consistently above target, comfortable with cold outreach, demos and closing.',
      experience: [
        {
          role: 'Business Development Executive',
          company: 'Billdesk Cloud Solutions',
          location: 'Pune',
          start: 'Apr 2022',
          end: 'Present',
          bullets:
            'Closed ₹96 lakh of new annual contracts in FY 2024-25, 118% of target\nBuilt a pipeline of 300+ qualified leads a quarter through LinkedIn and cold calling\nShortened the average sales cycle from 45 to 30 days with a 15-minute demo script',
        },
        {
          role: 'Sales Associate',
          company: 'Reliance Digital',
          location: 'Pune',
          start: 'Jun 2021',
          end: 'Mar 2022',
          bullets: 'Ranked first of 12 associates for accessory sales for 5 months running',
        },
      ],
      education: [{ degree: 'BBA, Marketing', school: 'Savitribai Phule Pune University', location: 'Pune', start: '2018', end: '2021', details: '' }],
      skills: 'B2B Sales, Lead Generation, Cold Calling, Product Demos, Negotiation, Salesforce CRM, Zoho CRM, Account Management',
      languages: 'English, Hindi, Marathi',
    },
  },
  {
    id: 'graduate-engineer',
    label: 'Fresher · Software',
    resume: {
      ...base('in', 'compact', '#3b3f99', 'plex'),
      contact: contact({ name: 'Karthik Raman', title: 'Graduate Software Engineer', location: 'Chennai, Tamil Nadu', website: 'github.com/example' }),
      summary:
        'Computer science graduate who has built and shipped two full-stack projects in React and Node.js. Strong in data structures, keen on backend work and ready to join immediately.',
      experience: [
        {
          role: 'Software Engineering Intern',
          company: 'Zentrix Labs',
          location: 'Chennai',
          start: 'Jan 2025',
          end: 'Jun 2025',
          bullets:
            'Built 6 REST endpoints in Node.js and Express for an internal HR portal used by 400 staff\nWrote Jest tests that raised coverage of the leave module from 35% to 80%',
        },
      ],
      education: [{ degree: 'B.E., Computer Science and Engineering', school: 'Anna University', location: 'Chennai', start: '2021', end: '2025', details: 'CGPA 8.4 / 10' }],
      skills: 'JavaScript, TypeScript, React, Node.js, Express, MongoDB, SQL, Git, Data Structures and Algorithms',
      projects: [
        { name: 'Campus canteen ordering app', link: 'github.com/example/canteen', bullets: 'React and Firebase app used by 1,200 students to pre-order meals' },
      ],
      languages: 'English, Tamil',
    },
  },
  {
    id: 'teacher',
    label: 'Teacher · 6 years',
    resume: {
      ...base('in', 'executive', '#5b2a86', 'serif'),
      contact: contact({ name: 'Fathima Nasrin', title: 'Primary School Teacher (CBSE)', location: 'Kozhikode, Kerala' }),
      summary:
        'CBSE primary teacher with 6 years teaching English and EVS to classes 3 to 5. Uses activity-based learning and smart-class tools, and keeps parents closely involved.',
      experience: [
        {
          role: 'Primary Teacher',
          company: 'Bharatiya Vidya Public School',
          location: 'Kozhikode',
          start: 'Jun 2020',
          end: 'Present',
          bullets:
            'Teach English and EVS to 3 sections of 35 students each\nRaised the class average in English reading assessments from 64% to 81% in one year\nLed the school reading club and organised 4 inter-school events',
        },
      ],
      education: [
        { degree: 'B.Ed', school: 'University of Calicut', location: 'Kozhikode', start: '2018', end: '2020', details: '' },
        { degree: 'B.A. English Literature', school: 'Farook College', location: 'Kozhikode', start: '2015', end: '2018', details: '' },
      ],
      skills: 'Lesson Planning, Activity-based Learning, Classroom Management, Smart Class Tools, Student Assessment, Parent Communication',
      certifications: 'CTET Paper I qualified (2019)',
      languages: 'English, Malayalam, Hindi, Arabic',
    },
  },
  {
    id: 'customer-support',
    label: 'Customer Support · 2 years',
    resume: {
      ...base('in', 'modern', '#0b5e8a', 'sans'),
      contact: contact({ name: 'Priya Sharma', title: 'Customer Support Executive', location: 'Jaipur, Rajasthan' }),
      summary:
        'Customer support executive with 2 years on voice and chat for an e-commerce brand. Calm with upset customers, fast on the ticketing system and rated in the top 10% for satisfaction.',
      experience: [
        {
          role: 'Customer Support Executive',
          company: 'ShopKart India',
          location: 'Jaipur',
          start: 'Mar 2024',
          end: 'Present',
          bullets:
            'Resolve 60+ calls and chats a day in English and Hindi with a 92% satisfaction score\nCut repeat complaints about refunds by 20% by writing clearer reply templates\nMentor 3 new joiners during their first month on the floor',
        },
      ],
      education: [{ degree: 'B.A.', school: 'University of Rajasthan', location: 'Jaipur', start: '2020', end: '2023', details: '' }],
      skills: 'Customer Service, Voice and Chat Support, Freshdesk, Zendesk, Complaint Resolution, Typing 45 wpm, MS Office',
      languages: 'English, Hindi',
    },
  },
];

const UAE: Example[] = [
  {
    id: 'uae-accountant',
    label: 'Accountant · UAE',
    resume: {
      ...base('ae', 'executive', '#1f3a68', 'serif'),
      contact: contact({
        name: 'Nikhil Das',
        title: 'Accountant',
        location: 'Dubai, UAE',
        phone: '+971 50 123 4567',
        nationality: 'Indian',
        visa: 'Employment visa (transferable)',
        availability: '30 days notice',
      }),
      summary:
        'Accountant with 5 years in UAE and India, covering VAT returns, month-end close and payables for trading companies. Comfortable with Tally, Zoho Books and UAE VAT rules.',
      experience: [
        {
          role: 'Accountant',
          company: 'Al Noor General Trading LLC',
          location: 'Dubai, UAE',
          start: 'Feb 2023',
          end: 'Present',
          bullets:
            'File quarterly UAE VAT returns for 3 group companies with no penalties since joining\nClose the books by day 5 of each month, down from day 12\nReconcile 6 bank accounts and manage payables for 150+ suppliers',
        },
        {
          role: 'Junior Accountant',
          company: 'Kerala Agro Exports',
          location: 'Kochi, India',
          start: 'Jun 2020',
          end: 'Jan 2023',
          bullets: 'Handled GST returns, TDS and payroll for 80 staff',
        },
      ],
      education: [{ degree: 'M.Com', school: 'University of Kerala', location: 'India', start: '2018', end: '2020', details: '' }],
      skills: 'UAE VAT, Month-end Close, Accounts Payable, Bank Reconciliation, Tally Prime, Zoho Books, MS Excel, IFRS Basics',
      languages: 'English, Hindi, Malayalam, Arabic (Basic)',
    },
  },
  {
    id: 'uae-driver',
    label: 'Light Driver · UAE',
    resume: {
      ...base('ae', 'classic', '#2f2f2f', 'serif'),
      contact: contact({
        name: 'Suresh Kumar',
        title: 'Light Vehicle Driver',
        location: 'Sharjah, UAE',
        phone: '+971 55 123 4567',
        nationality: 'Indian',
        visa: 'Visit visa (valid till Apr 2027)',
        availability: 'Immediate',
        licence: 'UAE light vehicle licence',
      }),
      summary:
        'Driver with 6 years of safe driving in the UAE and India, including company staff transport and deliveries. Knows Dubai, Sharjah and Ajman roads well, with a clean record.',
      experience: [
        {
          role: 'Company Driver',
          company: 'Emirates Facility Services',
          location: 'Sharjah, UAE',
          start: 'Mar 2022',
          end: 'Nov 2025',
          bullets:
            'Drove staff transport and site deliveries across Dubai, Sharjah and Ajman, 200+ km a day\nKept a zero-accident, zero-fine record for 3 years\nLogged daily vehicle checks and fuel so servicing was never missed',
        },
        {
          role: 'Delivery Driver',
          company: 'QuickMove Logistics',
          location: 'Coimbatore, India',
          start: 'Jan 2019',
          end: 'Feb 2022',
          bullets: 'Completed 40+ deliveries a day with 99% on-time delivery',
        },
      ],
      education: [{ degree: 'Higher Secondary (12th)', school: 'Government Higher Secondary School', location: 'India', start: '', end: '2018', details: '' }],
      skills: 'Defensive Driving, Route Planning, Google Maps, Vehicle Inspection, Delivery Handling, Customer Service, Time Management',
      languages: 'English, Hindi, Tamil, Malayalam',
    },
  },
  {
    id: 'uae-nurse',
    label: 'Nurse · UAE',
    resume: {
      ...base('ae', 'modern', '#0f6b6b', 'sans'),
      contact: contact({
        name: 'Anju Thomas',
        title: 'Registered Nurse',
        location: 'Abu Dhabi, UAE',
        phone: '+971 52 123 4567',
        nationality: 'Indian',
        visa: 'Visit visa',
        availability: 'Immediate',
        licence: 'DOH licence (eligible, Dataflow done)',
      }),
      summary:
        'Registered nurse with 5 years in emergency and medical wards. DOH eligible with Dataflow complete, BLS and ACLS certified, and ready to join immediately.',
      experience: [
        {
          role: 'Staff Nurse, Emergency',
          company: 'Aster Medcity',
          location: 'Kochi, India',
          start: 'Jun 2021',
          end: 'Oct 2025',
          bullets:
            'Triaged 50+ patients a shift in a 40-bed emergency department\nTook part in 300+ resuscitations as part of the code team\nAudited infection-control practice monthly, helping keep NABH accreditation',
        },
      ],
      education: [{ degree: 'B.Sc Nursing', school: 'Rajiv Gandhi University of Health Sciences', location: 'India', start: '2016', end: '2020', details: '' }],
      skills: 'Emergency Nursing, Triage, BLS and ACLS, Patient Assessment, Medication Administration, Infection Control, Electronic Health Records',
      certifications: 'BLS and ACLS, American Heart Association (2025)',
      languages: 'English, Malayalam, Hindi',
    },
  },
];

/** The main example, then role examples: the visitor's market first. */
export function examplesFor(m: MarketId): Example[] {
  const main = { id: 'sample', label: m === 'ae' ? 'Retail Sales · UAE' : 'Software Engineer · 6 years', resume: m === 'ae' ? SAMPLE_AE : SAMPLE };
  return m === 'ae' ? [main, ...UAE, ...INDIA.slice(0, 2)] : [main, ...INDIA, ...UAE.slice(0, 1)];
}

export const exampleById = (id: string): Example | undefined =>
  [...examplesFor('in'), ...examplesFor('ae')].find((e) => e.id === id && e.id !== 'sample');

/** True while the name is still one of the example people's names, so it is not the visitor's own. */
export const isExampleName = (name: string) =>
  [SAMPLE, SAMPLE_AE, ...INDIA.map((e) => e.resume), ...UAE.map((e) => e.resume)].some((r) => r.contact.name === name.trim());

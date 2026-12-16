import { useRef, type CSSProperties } from 'react';
import { SiteFooter, SiteHeader } from '../components/Site';
import { HeroDemo } from '../components/HeroDemo';
import { TemplateGallery } from '../components/TemplateGallery';
import { coverPriceLabel, expertPriceLabel, priceLabel, SHOW_COVER_LETTERS } from '../config';
import { openExpertChat } from '../components/ExpertChat';
import { useAuth } from '../cloud';
import { Link, navigate } from '../router';
import { useReveal } from '../useReveal';
import { MarketPill, MarketWelcome } from '../components/MarketPicker';
import { useMarket } from '../market';
import '../landing.css';
import { AtsUpload } from '../components/AtsUpload';
import { ExampleCarousel, ResumeCounter, Testimonials } from '../components/Proof';

const FAQ: [string, string][] = [
  [
    'Is aiBuildCV an AI resume builder?',
    'Yes. AI writing help turns rough notes into clear summary lines and achievement bullets, suggests skills for your role, and you can import an old CV from PDF or Word. You stay in control: every line is editable, and the ATS check flags anything a hiring system could misread.',
  ],
  [
    'Resume or CV: which one do I need?',
    'In India the words are used for the same thing: a one or two page summary of your education, skills and experience for a job application. aiBuildCV makes both. Use a short resume for most private sector jobs, and add sections like publications, certifications or projects when an employer or university asks for a detailed CV.',
  ],
  [
    'Can I make a CV for jobs in Dubai, Abu Dhabi or elsewhere in the UAE?',
    'Yes. Choose UAE when you start, or switch any resume to UAE in the editor. Your CV gets the details UAE recruiters look for first (nationality, visa status, current location, availability and languages), UAE-style headings, a photo or photo-free version, and tips for the UAE job market. The layout stays single-column and ATS-friendly.',
  ],
  [
    'Is there a resume format for freshers?',
    'Yes. Freshers can lead with education, projects, internships, certifications and skills, and leave out work experience. Experienced professionals lead with experience and achievements. Every template works for both.',
  ],
  [
    'What does ATS-friendly mean?',
    'Most companies run applications through an applicant tracking system (ATS) that reads your resume as text. Every aiBuildCV template is a single column with standard section headings and real, selectable text, so the system reads it in the right order. No tables, text boxes or images that scramble the result.',
  ],
  [
    'When do I pay?',
    `Only when you want the PDF. Build and preview your resume for free, no sign-up needed. Sign in with Google and pay ${priceLabel} once to download it. After that, download it as many times as you like, including after edits and template changes.`,
  ],
  [
    'Is this a subscription?',
    'No. One payment per resume, nothing renews, nothing to cancel.',
  ],
  [
    'Where is my resume stored?',
    'In My Documents, saved to your account so you can open it on any device after signing in. Your purchases are saved to your account too.',
  ],
  [
    'Can I use it for Naukri, LinkedIn and company portals?',
    'Yes. Upload the PDF. Once you have bought it, you can also use “Copy plain text” to paste your resume into portal forms that ask you to type it in.',
  ],
  [
    'Can someone write my resume for me?',
    `Yes. Our experts write it for you for ${expertPriceLabel}. Tap the green WhatsApp button at the bottom right to chat with us.`,
  ],
  [
    'How do I pay?',
    'UPI, cards, netbanking or wallets through Razorpay. We never see your card or bank details.',
  ],
];

const faqJsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
}).replace(/</g, '\\u003c');

const FEATURES: [string, string][] = [
  ['AI resume writer', 'Turn rough notes into strong summary lines and achievement bullets, written for the role you want.'],
  ['ATS resume checker', 'A live ATS score out of 100 for the things applicant tracking systems trip on, with the exact fix for each one and job description keyword matching.'],
  ['ATS-friendly resume templates', 'Single-column, professional resume templates with standard headings and real, selectable text.'],
  ['CV maker for every stage', 'Resume formats for freshers, experienced professionals and career changers. Switch layouts any time.'],
  ['Import your old CV', 'Drop in a PDF or Word CV and get an editable, ATS-ready resume in seconds.'],
  ['PDF for every job portal', 'A text-based PDF for Naukri, LinkedIn, Indeed and company career sites, plus plain text to paste into forms.'],
];

/** Stagger delay for the nth revealed item in a group. */
const d = (n: number, step = 0.09): CSSProperties => ({ '--d': `${n * step}s` }) as CSSProperties;

export function Landing() {
  const start = () => navigate('/new');
  const root = useRef<HTMLDivElement>(null);
  const auth = useAuth();
  const signedIn = auth.status === 'in' || auth.status === 'off';
  useReveal(root);
  const uae = useMarket() === 'ae';
  return (
    <div className="site landing" ref={root}>
      <SiteHeader />
      <MarketWelcome />

      <section className="hero">
        <svg className="hero-swoosh" viewBox="0 0 1200 760" aria-hidden="true" preserveAspectRatio="none">
          <path d="M-40 120C140 40 260 210 200 360S60 640 260 700s420-120 560-40 260 150 420 40" />
          <path d="M1240 60c-120 70-260 10-300 120s90 220 20 330-230 110-260 220" />
        </svg>
        <div className="hero-copy">
          <MarketPill />
          <h1>
            <span className="hero-kicker">
              {uae ? 'UAE CV maker for Dubai, Abu Dhabi & Sharjah jobs' : 'AI resume builder & ATS-friendly CV maker'}
            </span>
            Get past the resume bots.
            <br />
            <em>Get to the interview.</em>
          </h1>
          {uae ? (
            <p className="lead">
              Build an ATS-friendly UAE CV with your nationality, visa status and availability right where recruiters
              look. Pay {priceLabel} once, only when you download the PDF.
            </p>
          ) : (
            <p className="lead">
              Build an ATS-friendly resume with guided steps, a live preview and a live ATS score. Pay {priceLabel}{' '}
              once, only when you download the PDF.
            </p>
          )}
          <div className="cta-row">
            <button className="btn primary big" type="button" onClick={start}>
              {uae ? '+ Create my UAE CV' : '+ Create my resume'}
            </button>
            {signedIn ? (
              <Link href="/app" className="btn soft big">
                My Documents
              </Link>
            ) : (
              <Link href="/login" className="btn soft big">
                Log in
              </Link>
            )}
          </div>
          <p className="muted small">
            No sign-up to start. No subscription, nothing renews.{' '}
            <a href="#ats-check" className="hero-check">
              Check my resume’s ATS score →
            </a>
          </p>
          <ResumeCounter />
        </div>

        <div className="hero-art">
          <HeroDemo />
        </div>

        <ul className="facts">
          <li data-reveal style={d(1)}>
            <b>4</b> ATS-safe templates
          </li>
          <li data-reveal style={d(2)}>
            <b>{priceLabel}</b> one-time, per resume
          </li>
          <li data-reveal style={d(3)}>
            <b>100</b> point ATS score
          </li>
          <li data-reveal style={d(4)}>
            <b>0</b> subscriptions
          </li>
        </ul>
      </section>

      <section className="band" id="examples">
        <h2 data-reveal>{uae ? 'Example UAE CVs to start from' : 'Example resumes to start from'}</h2>
        <p className="lead" data-reveal style={d(1)}>
          See what yours will look like. Start from any example and change it to your own details.
        </p>
        <div data-reveal style={d(2)}>
          <ExampleCarousel />
        </div>
      </section>

      <Testimonials />

      <section className="band alt" id="ats-check">
        <div className="ats-band">
          <div data-reveal>
            <p className="eyebrow">ATS resume checker</p>
            <h2>What’s your resume’s ATS score?</h2>
            <p className="lead">
              Upload your current CV. We read it the way applicant tracking systems do and show your score with every fix,
              ranked by how many points it adds.
            </p>
            <ul>
              <li>Format, headings and contact details an ATS needs</li>
              <li>Action verbs, numbers and wording recruiters look for</li>
              <li>Keyword match against a job description</li>
            </ul>
          </div>
          <div data-reveal style={d(1)}>
            <AtsUpload id="landingAts" />
          </div>
        </div>
      </section>

      <section className="band" id="templates">
        <h2 data-reveal>Pick a template to start</h2>
        <p className="lead" data-reveal style={d(1)}>Every template is ATS-friendly. Switch any time; your content stays.</p>
        <div data-reveal style={d(2)}>
          <TemplateGallery />
        </div>
      </section>

      <section className="band" id="features">
        <h2 data-reveal>An AI resume builder made for ATS</h2>
        <p className="lead" data-reveal style={d(1)}>
          Everything you need to write a resume or CV that hiring software can read and recruiters want to read.
        </p>
        <ul className="feature-grid">
          {FEATURES.map(([t, body], n) => (
            <li key={t} data-reveal style={d(n + 1, 0.06)}>
              <h3>{t}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="band alt" id="how">
        <h2 data-reveal>Your resume in 3 steps</h2>
        <ol className="steps3">
          <li data-reveal style={d(1)}>
            <span className="num">1</span>
            <h3>Pick a template</h3>
            <p>Choose a layout, colour and font. Change your mind later without retyping anything.</p>
          </li>
          <li data-reveal style={d(2)}>
            <span className="num">2</span>
            <h3>Fill in guided sections</h3>
            <p>Tips for each section, a live A4 preview, and an ATS check that tells you exactly what to fix.</p>
          </li>
          <li data-reveal style={d(3)}>
            <span className="num">3</span>
            <h3>Download and apply</h3>
            <p>Pay {priceLabel} once for a clean PDF, or copy plain text for job portal forms.</p>
          </li>
        </ol>
      </section>

      <section className="band" id="why">
        <h2 data-reveal>What a hiring system actually reads</h2>
        <p className="lead" data-reveal style={d(1)}>Fancy layouts look good to people but often come out scrambled when software reads them.</p>
        <div className="compare">
          <div className="cmp bad" data-reveal style={d(2)}>
            <h3>Typical designed resume</h3>
            <pre>{`SKILLS  WORK EXPERIENCE  Excel
2019 – Sales Manager  ★★★★☆
Communication  ABC Pvt Ltd Pune
[image] Leadership  ★★★☆☆`}</pre>
            <p>Two columns, tables and skill bars get read across the page and mixed together.</p>
          </div>
          <div className="cmp good" data-reveal style={d(3)}>
            <h3>aiBuildCV resume</h3>
            <pre>{`ANANYA KRISHNAN
Senior Software Engineer
EXPERIENCE
Senior Software Engineer, Kiranakart
- Led a team of 5 to rebuild checkout…`}</pre>
            <p>One column and standard headings, read top to bottom exactly as you wrote it.</p>
          </div>
        </div>
      </section>

      <section className="band alt" id="pricing">
        <h2 data-reveal>Simple pricing</h2>
        <div className={SHOW_COVER_LETTERS ? 'plans three' : 'plans'}>
          <div className="plan featured" data-reveal style={d(1)}>
            <h3>Resume</h3>
            <p className="price-big">
              {priceLabel} <small>per resume, once</small>
            </p>
            <ul>
              <li>Try every template, colour and font free</li>
              <li>Live preview and ATS check</li>
              <li>Text-based PDF that ATS can read</li>
              <li>Unlimited re-downloads in the design you buy</li>
              <li>Edit any time, re-download free</li>
            </ul>
            <button className="btn primary big" type="button" onClick={start}>
              Create my resume <span className="arrow">→</span>
            </button>
          </div>
          {SHOW_COVER_LETTERS && (
            <div className="plan" data-reveal style={d(2)}>
              <h3>Cover letter</h3>
              <p className="price-big">
                {coverPriceLabel} <small>per cover letter</small>
              </p>
              <ul>
                <li>Styled to match your resume</li>
                <li>AI writing help included</li>
                <li>Text-based PDF download</li>
                <li>Unlimited re-downloads of that letter</li>
                <li>Pay by UPI</li>
              </ul>
              <button className="btn big" type="button" onClick={start}>
                Write a cover letter
              </button>
            </div>
          )}
          <div className="plan" data-reveal style={d(SHOW_COVER_LETTERS ? 3 : 2)}>
            <h3>Expert writing</h3>
            <p className="price-big">
              {expertPriceLabel} <small>we write it for you</small>
            </p>
            <ul>
              <li>A resume expert writes your resume</li>
              <li>Tailored to the jobs you want</li>
              <li>ATS-friendly layout and wording</li>
              <li>Chat with the expert on WhatsApp</li>
            </ul>
            <button className="btn big" type="button" onClick={openExpertChat}>
              Talk to an expert
            </button>
          </div>
        </div>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />
      <section className="band" id="faq">
        <h2 data-reveal>Questions</h2>
        <div className="faq">
          {FAQ.map(([q, a], n) => (
            <details key={q} data-reveal style={d(n + 1, 0.06)}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="band cta-band">
        <p className="eyebrow" data-reveal>
          Ready when you are
        </p>
        <h2 data-reveal>Your next interview starts with a resume that gets read.</h2>
        <div data-reveal style={d(1)}>
          <button className="btn primary big" type="button" onClick={start}>
            Create my resume <span className="arrow">→</span>
          </button>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

export function TemplatesPage() {
  return (
    <div className="site">
      <SiteHeader />
      <section className="band">
        <h1>Resume templates</h1>
        <p className="lead">Every template is single-column and ATS-friendly. Pick one; you can switch any time.</p>
        <TemplateGallery />
      </section>
      <SiteFooter />
    </div>
  );
}


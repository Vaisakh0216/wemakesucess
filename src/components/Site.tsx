import { Brand } from './Brand';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../cloud';
import { SHOW_LEGAL } from '../config';
import { Link } from '../router';
import { AccountButton } from './Account';

export function SiteHeader() {
  const auth = useAuth();
  const out = auth.status === 'out';
  return (
    <header className="site-top">
      <Brand />
      <nav className="site-nav" aria-label="Main">
        <Link href="/templates">Templates</Link>
        <a href="/#how">How it works</a>
        <a href="/#pricing">Pricing</a>
        <a href="/#faq">FAQ</a>
      </nav>
      <div className="site-actions">
        <ThemeToggle />
      {out ? (
        <>
          <Link href="/login" className="site-login">
            Log in
          </Link>
          <Link href="/new" className="btn outline">
            Get started
          </Link>
        </>
      ) : (
        <>
          <AccountButton />
          <Link href="/app" className="btn outline">
            My Documents
          </Link>
        </>
      )}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="foot-brand">
        <Brand />
        <p>ATS-friendly resumes that hiring software can read. ₹299 per resume, once.</p>
      </div>
      <div className="foot-cols">
        <div>
          <h4>Resume</h4>
          <a href="/resume-templates">Resume templates</a>
          <Link href="/app">My Documents</Link>
        </div>
        <div>
          <h4>Guides</h4>
          <a href="/ai-resume-builder">AI resume builder</a>
          <a href="/ats-resume-checker">ATS resume checker</a>
          <a href="/how-to-write-a-resume">How to write a resume</a>
          <a href="/resume-format-for-freshers">Resume for freshers</a>
          <a href="/resume-vs-cv">Resume vs CV</a>
          <a href="/cv-maker">CV maker</a>
        </div>
        <div>
          <h4>Company</h4>
          <a href="/#pricing">Pricing</a>
          {SHOW_LEGAL && <a href="/legal/contact.html">Contact</a>}
          <a href="/#faq">FAQ</a>
        </div>
        {SHOW_LEGAL && (
          <div>
            <h4>Legal</h4>
            <a href="/legal/terms.html">Terms</a>
            <a href="/legal/privacy.html">Privacy</a>
            <a href="/legal/refunds.html">Refunds</a>
            <a href="/legal/delivery.html">Delivery</a>
          </div>
        )}
      </div>
      <p className="copy">© {new Date().getFullYear()} aiBuildCV</p>
    </footer>
  );
}

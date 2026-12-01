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
      <Link href="/" className="brand" aria-label="wemakesucess home">
        <span className="mark" aria-hidden="true">
          w
        </span>
        <span className="brand-name">wemakesucess</span>
      </Link>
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
        <Link href="/" className="brand">
          <span className="mark" aria-hidden="true">
            w
          </span>
          <span className="brand-name">wemakesucess</span>
        </Link>
        <p>ATS-friendly resumes that hiring software can read. ₹299 per resume, once.</p>
      </div>
      <div className="foot-cols">
        <div>
          <h4>Resume</h4>
          <Link href="/templates">Resume templates</Link>
          <Link href="/app">My Documents</Link>
          <a href="/#how">How to write a resume</a>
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
      <p className="copy">© {new Date().getFullYear()} wemakesucess</p>
    </footer>
  );
}

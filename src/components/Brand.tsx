import { Link } from '../router';

/** The brand name as written everywhere people read it. The domain stays lowercase: aibuildcv.com. */
export const BRAND = 'aiBuildCV';

/** The logo mark: a resume page with a folded corner and an AI spark. Colours follow the site theme. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path d="M9 6h9l5.5 5.5V25a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 25V7.5A1.5 1.5 0 0 1 9 6z" fill="#fff" />
      <path d="M18 6v4.5a1 1 0 0 0 1 1h4.5z" fill="var(--accent)" opacity=".28" />
      <path d="M10.8 15.2h6.4M10.8 18.6h4.6M10.8 22h5.4" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M21.3 15.6c.35 2.05 1.1 2.8 3.15 3.15-2.05.35-2.8 1.1-3.15 3.15-.35-2.05-1.1-2.8-3.15-3.15 2.05-.35 2.8-1.1 3.15-3.15z" fill="#f5a524" />
    </svg>
  );
}

/** "aiBuildCV" with "ai" in the accent colour. */
export function BrandName() {
  return (
    <span className="brand-name">
      <span className="brand-ai">ai</span>Build<span className="brand-cv">CV</span>
    </span>
  );
}

/** Logo and name, linking home. */
export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="brand" aria-label={`${BRAND} home`}>
      <BrandMark />
      <BrandName />
    </Link>
  );
}

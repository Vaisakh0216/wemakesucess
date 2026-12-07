import { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import { trackPage } from './analytics';
import { isPublicPath, requireSignIn, useAuth } from './cloud';
import { SHOW_COVER_LETTERS } from './config';
import { createDoc, getCover, getResume, listDocs, subscribeDocs } from './docs';
import { SAMPLE, TEMPLATES } from './shared/resume';
import { ExpertChat } from './components/ExpertChat';
import { Landing, TemplatesPage } from './pages/Landing';
import { LoginPage } from './pages/Login';
import { Link, navigate, usePath } from './router';
import { limitPath, resumeBlocker } from './limit';

// Only super admins open this, so it is a separate download.
// Signed-in pages load on demand, so the public home page downloads less and paints sooner.
const Documents = lazy(() => import('./pages/Documents').then((m) => ({ default: m.Documents })));
const EditorPage = lazy(() => import('./pages/EditorPage').then((m) => ({ default: m.EditorPage })));
const CoverEditorPage = lazy(() => import('./pages/CoverEditorPage').then((m) => ({ default: m.CoverEditorPage })));
const AdminPage = lazy(() => import('./pages/Admin').then((m) => ({ default: m.AdminPage })));

const HOME_TITLE = 'aiBuildCV: AI Resume Builder & ATS CV Maker | ₹299 once';
const INDEX = 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1';

/** Pages that show the expert writing chat. The editors are left out so it never covers the preview or toolbar. */
const CHAT_PATHS = ['/', '/templates', '/app'];

export default function App() {
  const path = usePath();
  useEffect(() => trackPage(), [path]);
  return (
    <>
      <Suspense fallback={<Loading text="Loading…" />}>
        <Page path={path} />
      </Suspense>
      {CHAT_PATHS.includes(path) && <ExpertChat />}
    </>
  );
}

function Page({ path }: { path: string }) {
  const auth = useAuth();
  // Re-render when documents arrive from the account, so a just-synced document opens.
  useSyncExternalStore(subscribeDocs, listDocs);
  const locked = !isPublicPath(path) && (auth.status === 'loading' || auth.status === 'out');

  useEffect(() => {
    if (!path.startsWith('/edit/') && !path.startsWith('/cover/') && path !== '/app' && path !== '/admin') document.title = HOME_TITLE;
    // Only the home page is for search engines; the rest is behind sign-in.
    document.querySelector('meta[name="robots"]')?.setAttribute('content', path === '/' ? INDEX : 'noindex,nofollow');
  }, [path]);

  if (path === '/') return <Landing />;
  if (path === '/login') return <LoginPage />;
  // Everything else is for signed-in users. (With sign-in switched off, as in local dev, it stays open.)
  if (auth.status === 'out') return <SignInFirst />;
  if (locked) return <Loading text="Checking your sign-in…" />;
  // Just signed in on this device: wait for the account's documents before saying one is missing.
  const syncing = auth.status === 'in' && !auth.ready;
  if (path === '/templates') return <TemplatesPage />;
  if (path === '/app') return <Documents />;
  if (path === '/admin')
    return (
      <Suspense fallback={null}>
        <AdminPage />
      </Suspense>
    );
  if (path === '/new') return <NewResume />;
  const m = path.match(/^\/edit\/([0-9a-f-]{36})$/i);
  if (m)
    return getResume(m[1]) ? (
      <EditorPage key={m[1]} docId={m[1]} />
    ) : syncing ? (
      <Loading text="Loading your documents…" />
    ) : (
      <NotFound what="That resume is not in your documents." />
    );
  const cv = path.match(/^\/cover\/([0-9a-f-]{36})$/i);
  if (cv && SHOW_COVER_LETTERS)
    return getCover(cv[1]) ? (
      <CoverEditorPage key={cv[1]} docId={cv[1]} />
    ) : syncing ? (
      <Loading text="Loading your documents…" />
    ) : (
      <NotFound what="That cover letter is not in your documents." />
    );
  return <NotFound />;
}

/** /new starts a resume; /new?template=x starts from that template's example. */
function newDocPath() {
  const tpl = TEMPLATES.find((t) => t.id === new URLSearchParams(location.search).get('template'));
  return `/edit/${(tpl ? createDoc({ data: { ...SAMPLE, template: tpl.id, font: tpl.font }, via: 'template' }) : createDoc({ via: 'new' })).id}`;
}

/** /new: start a resume, unless an unpaid one already exists (then My Documents explains why). */
function NewResume() {
  const done = useRef(false); // StrictMode runs effects twice; create only one document
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    resumeBlocker().then((d) => navigate(d ? limitPath(d) : newDocPath(), true));
  }, []);
  return <Loading text="Starting your resume…" />;
}

/** Signed out on a members-only page: go to sign-in, and come back here afterwards. */
function SignInFirst() {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    requireSignIn(location.pathname + location.search);
  }, []);
  return <Loading text="Taking you to sign in…" />;
}

function Loading({ text }: { text: string }) {
  return (
    <div className="notfound" role="status" aria-live="polite">
      <p className="muted">{text}</p>
    </div>
  );
}

function NotFound({ what = 'This page does not exist.' }: { what?: string }) {
  return (
    <div className="notfound">
      <h1>Not found</h1>
      <p>{what}</p>
      <Link href="/app" className="btn primary">
        Go to My Documents
      </Link>
    </div>
  );
}

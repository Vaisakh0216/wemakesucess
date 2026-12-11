import type { SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { track } from './analytics';
import { clearLocalDocs, deletedIds, forgetDeleted, listDocs, mergeDocs, subscribeDocs, type Doc } from './docs';
import { bindLegacyPurchases, clearUnlocks, fetchConfig, purchasesFor, saveUnlock, UNLOCK_EVENT, type Unlock } from './payments';
import { navigate } from './router';

/**
 * Accounts (Supabase Auth: email link and Google) and sync of "My Documents".
 * Everything is optional: with no Supabase settings on the server, sign-in is
 * hidden and documents stay in this browser as before. The Supabase library is
 * only downloaded when sign-in is switched on.
 */

export interface Account {
  id: string;
  email: string;
  name: string;
}

export interface AuthState {
  /** off: sign-in not configured. loading: checking the session. */
  status: 'off' | 'loading' | 'out' | 'in';
  user: Account | null;
  sync: 'idle' | 'syncing' | 'error';
  /** What went wrong on the last failed sync, in words the account menu can show. */
  syncError: string | null;
  /** True once the account's documents have been pulled after signing in (or the pull failed). */
  ready: boolean;
  /** Why the last sign-in attempt failed, to show on the sign-in page. */
  error: string | null;
}

let state: AuthState = { status: 'loading', user: null, sync: 'idle', syncError: null, ready: false, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => state,
  );
}

let client: Promise<SupabaseClient | null> | null = null;

function getClient(): Promise<SupabaseClient | null> {
  return (client ??= fetchConfig().then(async (cfg) => {
    if (!cfg.auth) return null;
    const { createClient } = await import('@supabase/supabase-js');
    return createClient(cfg.auth.url, cfg.auth.anonKey, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }));
}

const redirectTo = () => `${location.origin}/app`;

/*
 * Where to go back to after signing in (e.g. the editor, to finish a download).
 * Kept in this browser rather than in the sign-in link, so Supabase's list of
 * allowed redirect addresses only needs /app.
 */
const NEXT_KEY = 'wms.afterSignIn';

export function setAfterSignIn(path: string) {
  try {
    localStorage.setItem(NEXT_KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    /* ignore */
  }
}

/** Pages anyone can open. Everything else needs a signed-in account (when sign-in is on). */
export const isPublicPath = (path: string) => path === '/' || path === '/login';

/** Send a signed-out visitor to sign in, then bring them back to `path`. */
export function requireSignIn(path: string) {
  setAfterSignIn(path);
  navigate('/login', true);
}

/** Read a sign-in error that Supabase put in the address after a failed redirect. */
function readUrlError(): string | null {
  const p = new URLSearchParams(location.search);
  const h = new URLSearchParams(location.hash.slice(1));
  const msg = p.get('error_description') || h.get('error_description');
  return msg ? msg.replace(/\+/g, ' ') : null;
}

/** Go back to the saved page, if it was saved in the last hour and we are on /app or /login. */
function resumeAfterSignIn() {
  try {
    const v = JSON.parse(localStorage.getItem(NEXT_KEY) || 'null') as { path?: string; at?: number } | null;
    if (!v?.path || !v.path.startsWith('/') || v.path.startsWith('//')) return;
    if (!['/app', '/login'].includes(location.pathname)) return;
    localStorage.removeItem(NEXT_KEY);
    if (Date.now() - (v.at ?? 0) < 3_600_000) navigate(v.path, true);
  } catch {
    /* ignore */
  }
}

/** Start once at page load: restore the session and keep documents in sync. */
export async function initAuth() {
  const urlError = readUrlError();
  const hadCode = new URLSearchParams(location.search).has('code');
  const sb = await getClient().catch(() => null);
  if (!sb) return set({ status: 'off' });
  sb.auth.onAuthStateChange((_event, session) => {
    const u = session?.user;
    const prev = state.user?.id;
    set({
      status: u ? 'in' : 'out',
      user: u
        ? {
            id: u.id,
            email: u.email ?? '',
            name: String(u.user_metadata?.full_name ?? u.user_metadata?.name ?? u.email ?? ''),
          }
        : null,
      ...(u ? { error: null } : {}),
      ...(u && u.id !== prev ? { ready: false } : {}),
    });
    if (u && u.id !== prev) {
      // "new" marks an account made in the last few minutes: a first sign-in.
      const made = Date.parse(u.created_at ?? '');
      track('signed_in', { new: Date.now() - made < 10 * 60_000, via: String(u.app_metadata?.provider ?? '') });
    }
    // Supabase calls back inside its own lock; sync after it returns.
    if (u && u.id !== prev)
      setTimeout(() => {
        // Pull the account's documents first, so the page we return to exists here.
        void syncNow().finally(() => {
          set({ ready: true });
          resumeAfterSignIn();
        });
      }, 0);
  });
  const { data, error } = await sb.auth.getSession().catch((e: unknown) => ({ data: { session: null }, error: e }));
  if (!data.session) {
    let why = urlError;
    if (!why && hadCode)
      why = 'That sign-in link could not be used in this browser. Open it in the same browser where you asked for it, or sign in again below.';
    if (!why && error) why = 'Could not check your sign-in. Please try again.';
    set({ status: 'out', error: why });
    // Drop the failed code or error from the address so a refresh starts clean.
    if (hadCode || urlError) history.replaceState(history.state, '', location.pathname);
  }

  let timer: number | undefined;
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => void pushChanges(), 1500);
  };
  subscribeDocs(later);
  addEventListener(UNLOCK_EVENT, later);
  addEventListener('online', later);
}

export async function signInWithEmail(email: string) {
  const sb = await getClient();
  if (!sb) throw new Error('Sign-in is not available yet.');
  track('signin_start', { via: 'email' });
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
  if (error) throw new Error(error.message);
}

export async function signInWithGoogle() {
  const sb = await getClient();
  if (!sb) throw new Error('Sign-in is not available yet.');
  track('signin_start', { via: 'google' });
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
  if (error) throw new Error(error.message);
}

/** The signed-in user's access token, for server calls that need to know who is asking. */
export async function accessToken(): Promise<string | null> {
  const sb = await getClient().catch(() => null);
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Save anything not yet in the account, then sign out and clear this browser's
 * copies, so the next person on a shared computer does not see them.
 */
export async function signOut(force = false) {
  const sb = await getClient();
  if (!sb) return;
  const ok = force || (await pushChanges());
  if (!ok) throw new Error(`Could not save your latest changes to your account. ${state.syncError ?? ''}`.trim());
  await sb.auth.signOut();
  set({ ready: false });
  pushed.clear();
  clearLocalDocs();
  clearUnlocks();
}

/* ---------- sync ---------- */

interface Row {
  id: string;
  kind: 'resume' | 'cover';
  title: string;
  tags: string[];
  data: unknown;
  unlock: Unlock | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** What was last written to the account for each document: updatedAt plus whether it carried a purchase. */
const pushed = new Map<string, string>();
const stamp = (d: Doc) => d.updatedAt + paidStamp(paidUnlock(d.id));
/** Changes whenever a purchase is added or learns its design, so the account gets the new set. */
const paidStamp = (u: Unlock | null) =>
  isReal(u) ? '+paid:' + [u, ...(u.more ?? [])].map((x) => `${x.orderId}/${x.tpl ?? ''}`).join(',') : '';

/** Real purchases (server-signed, or paid by UPI) go to the account; demo unlocks stay local. */
const isReal = (u: Unlock | null | undefined): u is Unlock => !!u && !u.demo && !!(u.token || u.upi);
/** Every real purchase for a document (one per design bought), packed as the account stores it. */
function paidUnlock(id: string): Unlock | null {
  const real = purchasesFor(id).filter(isReal);
  return real.length ? { ...real[0], ...(real.length > 1 ? { more: real.slice(1) } : {}) } : null;
}

const toRow = (d: Doc, userId: string) => ({
  user_id: userId,
  id: d.id,
  kind: d.kind,
  title: d.title,
  tags: d.tags,
  data: d.data,
  unlock: paidUnlock(d.id),
  created_at: d.createdAt,
  updated_at: d.updatedAt,
  deleted_at: null,
});

let running: Promise<boolean> | null = null;

/** Turn a Supabase/PostgREST error into a short reason, and log the full one for debugging. */
function describe(e: unknown): string {
  const err = (e ?? {}) as { code?: string; message?: string; status?: number };
  console.warn('[sync] failed', e);
  const code = err.code ?? '';
  const msg = err.message ?? String(e);
  if (code === '42501' || /permission denied/i.test(msg))
    return 'The database is missing permissions for documents. Run the latest supabase/schema.sql in Supabase.';
  if (code === '42P01' || code === 'PGRST205' || /does not exist|could not find the table/i.test(msg))
    return 'The documents table is missing. Run supabase/schema.sql in Supabase.';
  if (code === 'PGRST106' || /invalid schema/i.test(msg))
    return 'The public schema is not exposed to the Data API. Turn it on in Supabase under Project Settings, Data API.';
  if (/document limit reached/i.test(msg)) return 'This account has reached its 200-document limit. Delete some documents and try again.';
  if (/documents_data_size/i.test(msg)) return 'One document is too large to save. Try a smaller photo.';
  if (err.status === 401 || /jwt|token/i.test(msg)) return 'Your sign-in has expired. Sign out and sign in again.';
  if (/failed to fetch|network/i.test(msg)) return 'Could not connect. Check your internet connection.';
  return msg.slice(0, 200);
}

const fail = (e: unknown) => set({ sync: 'error', syncError: describe(e) });

/** Full two-way sync: pull the account's documents, merge, then push what is newer here. */
export function syncNow(): Promise<boolean> {
  return (running ??= (async () => {
    const sb = await getClient();
    const user = state.user;
    if (!sb || !user) return false;
    set({ sync: 'syncing' });
    try {
      const { data, error } = await sb
        .from('documents')
        .select('id,kind,title,tags,data,unlock,created_at,updated_at,deleted_at')
        .returns<Row[]>();
      if (error) throw error;
      const rows = data ?? [];
      const live = rows.filter((r) => !r.deleted_at);
      mergeDocs(
        live.map((r) => ({ id: r.id, kind: r.kind, title: r.title, tags: r.tags, data: r.data, createdAt: r.created_at, updatedAt: r.updated_at })),
        rows.filter((r) => r.deleted_at).map((r) => r.id),
      );
      for (const r of live)
        if (isReal(r.unlock)) {
          saveUnlock({ ...r.unlock, rid: r.id });
          // Purchases from before designs were sold separately cover the design the resume has now.
          const tpl = (r.data as { template?: unknown } | null)?.template;
          if (r.kind === 'resume' && typeof tpl === 'string') bindLegacyPurchases(r.id, tpl);
        }
      pushed.clear();
      for (const r of live) pushed.set(r.id, r.updated_at + paidStamp(r.unlock));
      set({ sync: 'idle', syncError: null });
    } catch (e) {
      fail(e);
      return false;
    } finally {
      running = null;
    }
    return pushChanges();
  })());
}

/** Write local changes and deletions to the account. Returns false if anything failed. */
async function pushChanges(): Promise<boolean> {
  const sb = await getClient();
  const user = state.user;
  if (!sb || !user) return true;
  const changed = listDocs().filter((d) => pushed.get(d.id) !== stamp(d));
  const gone = deletedIds();
  if (!changed.length && !gone.length) return true;
  set({ sync: 'syncing' });
  try {
    if (changed.length) {
      const { error } = await sb.from('documents').upsert(changed.map((d) => toRow(d, user.id)));
      if (error && changed.length === 1) throw error;
      if (error) {
        // Save the documents one by one, so one that cannot be saved does not hold back the rest.
        let firstError: unknown = null;
        for (const d of changed) {
          const r = await sb.from('documents').upsert(toRow(d, user.id));
          if (r.error) firstError ??= r.error;
          else pushed.set(d.id, stamp(d));
        }
        if (firstError) throw firstError;
      } else changed.forEach((d) => pushed.set(d.id, stamp(d)));
    }
    if (gone.length) {
      const now = new Date().toISOString();
      const { error } = await sb.from('documents').update({ deleted_at: now, data: {}, unlock: null }).in('id', gone);
      if (error) throw error;
      forgetDeleted(gone);
      gone.forEach((id) => pushed.delete(id));
    }
    set({ sync: 'idle', syncError: null });
    return true;
  } catch (e) {
    fail(e);
    return false;
  }
}

let adminCheck: { uid: string; answer: Promise<boolean> } | null = null;

/** The signed-in account is a super admin (asked once per account per page load). */
export async function isAdmin(): Promise<boolean> {
  const sb = await getClient().catch(() => null);
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return false;
  if (adminCheck?.uid !== uid) {
    adminCheck = {
      uid,
      answer: Promise.resolve(sb.rpc('is_admin')).then(
        (r) => r.data === true,
        () => false,
      ),
    };
  }
  return adminCheck.answer;
}

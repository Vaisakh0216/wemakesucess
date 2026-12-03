import type { Env } from './env.js';

export const authConfigured = (env: Env) => !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY);

export const bearer = (request: Request) => request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ?? null;

/** The signed-in Supabase user for an access token, or null if the token is missing or not valid. */
export async function supabaseUser(env: Env, token: string | null): Promise<{ id: string; email: string } | null> {
  if (!token || !authConfigured(env)) return null;
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY!, authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!res?.ok) return null;
  const u = (await res.json().catch(() => null)) as { id?: unknown; email?: unknown } | null;
  return typeof u?.id === 'string' ? { id: u.id, email: typeof u.email === 'string' ? u.email : '' } : null;
}

/**
 * Call a Supabase SQL function (PostgREST RPC). With a user token it runs as that
 * user; with the service-role key it runs as the server. Never throws: recording
 * is best-effort and must not stop a purchase from unlocking.
 */
export async function supabaseRpc(env: Env, fn: string, args: Record<string, unknown>, as: { token: string } | 'service'): Promise<boolean> {
  const r = await supabaseCall(env, fn, args, as);
  if (!r.ok) console.error(JSON.stringify({ event: 'supabase_rpc_failed', fn, status: r.status, code: r.code, message: r.message }));
  return r.ok;
}

export interface RpcResult {
  ok: boolean;
  /** HTTP status; 0 when the call could not be made (no key, network error). */
  status: number;
  /** Postgres / PostgREST error code, e.g. 42501 (no permission) or PGRST202 (function missing). */
  code: string;
  message: string;
  body: unknown;
}

/** Like supabaseRpc, but returns the result and Supabase's error, for diagnostics. Never throws. */
export async function supabaseCall(env: Env, fn: string, args: Record<string, unknown>, as: { token: string } | 'service'): Promise<RpcResult> {
  const none = (message: string): RpcResult => ({ ok: false, status: 0, code: '', message, body: null });
  if (!authConfigured(env)) return none('sign_in_not_configured');
  const key = as === 'service' ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_ANON_KEY;
  const auth = as === 'service' ? env.SUPABASE_SERVICE_ROLE_KEY : as.token;
  if (!key || !auth) return none(as === 'service' ? 'service_key_missing' : 'no_token');
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${auth}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  }).catch(() => null);
  if (!res) return none('network_error');
  const text = await res.text().catch(() => '');
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const err = !res.ok && body && typeof body === 'object' ? (body as { code?: unknown; message?: unknown }) : {};
  return {
    ok: res.ok,
    status: res.status,
    code: typeof err.code === 'string' ? err.code : '',
    message: typeof err.message === 'string' ? err.message.slice(0, 300) : res.ok ? '' : text.slice(0, 300),
    body: res.ok ? body : null,
  };
}

/**
 * Read rows from a Supabase table as the signed-in user, so row-level security limits
 * the result to their own rows. Returns null when the read could not be made.
 */
export async function supabaseSelect<T>(env: Env, query: string, token: string): Promise<T[] | null> {
  if (!authConfigured(env) || !token) return null;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: env.SUPABASE_ANON_KEY!, authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!res?.ok) return null;
  const rows = await res.json().catch(() => null);
  return Array.isArray(rows) ? (rows as T[]) : null;
}

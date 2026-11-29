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
  if (!authConfigured(env)) return false;
  const key = as === 'service' ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_ANON_KEY;
  const auth = as === 'service' ? env.SUPABASE_SERVICE_ROLE_KEY : as.token;
  if (!key || !auth) return false;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${auth}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  }).catch(() => null);
  if (!res?.ok) console.error(JSON.stringify({ event: 'supabase_rpc_failed', fn, status: res?.status ?? 0 }));
  return !!res?.ok;
}

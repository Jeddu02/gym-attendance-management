import { getSupabaseClient } from './supabase';

export async function stagingEntranceRequest(body: Record<string, unknown>, owner = false) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (owner) {
    const { data, error } = await getSupabaseClient().auth.getSession();
    if (error || !data.session) throw Error('OWNER_ACCESS_REQUIRED');
    headers.set('Authorization', `Bearer ${data.session.access_token}`);
  }
  const response = await fetch('/api/staging-entrance', {
    method: 'POST', headers, body: JSON.stringify(body), credentials: 'same-origin',
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(14_000),
  });
  const data = await response.json();
  if (!response.ok) throw Error(typeof data?.error === 'string' ? data.error : 'ENTRANCE_UNAVAILABLE');
  return data;
}

import { withBrowserCors } from '../_shared/browser-cors.ts';
import { readPinRequestBody } from '../_shared/pin-recovery.ts';
import { entranceSigningKey, issueEntrancePass, verifyEntrancePass } from './pass.ts';

const stagingOrigin = 'https://gymforce-staging.pages.dev';
const stagingBackend = 'https://yucmfsjvjskefrxfhtbd.supabase.co';
const publicKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
const configured = Deno.env.get('APP_ORIGIN') === stagingOrigin && Deno.env.get('SUPABASE_URL') === stagingBackend;
const signingKey = configured ? entranceSigningKey(Deno.env.get('STAGING_ENTRANCE_QR_SIGNING_KEY')) : Promise.resolve(null);
const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': stagingOrigin, 'Vary': 'Origin' };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

Deno.serve(withBrowserCors(stagingOrigin, async (request: Request) => {
  if (request.method !== 'POST') return json({ error: 'ENTRANCE_UNAVAILABLE' }, 405);
  try {
    const key = await signingKey;
    if (!key || !publicKey) return json({ error: 'ENTRANCE_UNAVAILABLE' }, 503);
    let input: unknown;
    try { input = await readPinRequestBody(request, 512); }
    catch { return json({ error: 'INVALID_ENTRANCE_REQUEST' }, 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return json({ error: 'INVALID_ENTRANCE_REQUEST' }, 400);
    const body = input as Record<string, unknown>;
    if (body.action === 'verify' && Object.keys(body).length === 2 && 'pass' in body) {
      return json({ accepted: await verifyEntrancePass(key, body.pass, Date.now()) });
    }
    if (body.action !== 'issue' || Object.keys(body).length !== 1) return json({ error: 'INVALID_ENTRANCE_REQUEST' }, 400);
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return json({ error: 'OWNER_ACCESS_REQUIRED' }, 403);

    const response = await fetch(`${stagingBackend}/functions/v1/owner-status`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.any([request.signal, AbortSignal.timeout(4000)]),
      headers: { 'Content-Type': 'application/json', Origin: stagingOrigin, Authorization: authorization, apikey: publicKey },
      body: '{}',
    });
    if (response.status === 401 || response.status === 403) return json({ error: 'OWNER_ACCESS_REQUIRED' }, 403);
    if (!response.ok) return json({ error: 'ENTRANCE_UNAVAILABLE' }, 503);
    const owner = await response.json();
    if (owner.authenticated !== true || owner.isActiveOwner !== true || owner.authorizationReady !== true) {
      return json({ error: 'OWNER_ACCESS_REQUIRED' }, 403);
    }
    return json(await issueEntrancePass(key, Date.now()));
  } catch {
    return json({ error: 'ENTRANCE_UNAVAILABLE' }, 503);
  }
}));

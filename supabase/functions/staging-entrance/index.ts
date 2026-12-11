import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { verifyTurnstile } from '../_shared/turnstile.ts';
import { readIngressBody } from '../_shared/walkin-ingress.ts';
import { createMobileLookupHash, encryptMobile } from '../_shared/member-mobile.ts';
import { toPostgresBytea } from '../_shared/postgres-bytea.ts';
import { entranceSigningKey } from '../staging-entrance-qr/pass.ts';
import { handleStagingEntrance } from './actions.ts';
import { requestStagingCashWalkin } from './walk-in.ts';

const origin = 'https://gymforce-staging.pages.dev';
const backend = 'https://yucmfsjvjskefrxfhtbd.supabase.co';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const publicKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
const proxySecret = Deno.env.get('STAGING_ENTRANCE_PROXY_SECRET');
const configured = Deno.env.get('APP_ORIGIN') === origin && Deno.env.get('SUPABASE_URL') === backend &&
  Deno.env.get('STAGING_ENTRANCE_ENABLED') === 'true';
const walkinsEnabled = Deno.env.get('STAGING_ENTRANCE_WALKINS_ENABLED') === 'true';
const signingKey = configured ? entranceSigningKey(Deno.env.get('STAGING_ENTRANCE_QR_SIGNING_KEY')) : Promise.resolve(null);
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

function trustedProxy(provided: string | null) {
  if (!proxySecret || !/^[a-f0-9]{64}$/.test(proxySecret) || !provided || !/^[a-f0-9]{64}$/.test(provided)) return false;
  let mismatch = 0;
  for (let index = 0; index < 64; index++) mismatch |= provided.charCodeAt(index) ^ proxySecret.charCodeAt(index);
  return mismatch === 0;
}

Deno.serve(async (request: Request) => {
  if (!configured || request.headers.get('Origin') !== origin || !trustedProxy(request.headers.get('x-gymforce-entrance-proxy'))) {
    return json({ error: 'ENTRANCE_UNAVAILABLE' }, 404);
  }
  if (request.method !== 'POST') return json({ error: 'INVALID_ENTRANCE_REQUEST' }, 405);
  if (!serviceKey || !publicKey) return json({ error: 'ENTRANCE_UNAVAILABLE' }, 503);
  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(11_000)]);
  let input: unknown;
  try { input = await readIngressBody(request, AbortSignal.any([deadline, AbortSignal.timeout(2000)]), 4096); }
  catch { return json({ error: 'INVALID_ENTRANCE_REQUEST' }, 400); }

  try {
    const key = await signingKey;
    if (!key) return json({ error: 'ENTRANCE_UNAVAILABLE' }, 503);
    const service = createClient(backend, serviceKey, { auth });
    const api = service.schema('api');
    async function call(name: string, args: Record<string, unknown>, timeout: number) {
      const result = await api.rpc(name, args).abortSignal(AbortSignal.any([deadline, AbortSignal.timeout(timeout)]));
      return { data: result.data as unknown, error: result.error };
    }
    async function rpc(name: string, args: Record<string, unknown>) {
      const result = await call(name, args, 5000);
      if (result.error) throw Error('ENTRANCE_UNAVAILABLE');
      return result.data;
    }

    const reply = await handleStagingEntrance(input, request.headers.get('x-gymforce-linked-device'),
      request.headers.get('Authorization'), {
        key, now: Date.now,
        register: async (registration, operationId) => {
          const [hash, encrypted] = await Promise.all([
            createMobileLookupHash(registration.mobile), encryptMobile(registration.mobile),
          ]);
          return rpc('staging_request_registration', {
            p_reference: operationId, p_full_name: registration.fullName,
            p_mobile_lookup_hash: toPostgresBytea(hash), p_mobile_encrypted: toPostgresBytea(encrypted),
          });
        },
        findRegistration: async (actor, mobile) => rpc('staging_find_registration', {
          p_actor: actor, p_mobile_lookup_hash: toPostgresBytea(await createMobileLookupHash(mobile)),
        }),
        acceptRegistration: (actor, reference) => rpc('staging_accept_registration', { p_actor: actor, p_reference: reference }),
        checkIn: (hash) => rpc('staging_linked_member_checkin', { p_device_hash: hash }),
        redeem: async (link, device) => await rpc('staging_redeem_member_link', { p_link_hash: link, p_device_hash: device }) === true,
        issueLink: async (actor, member, link) => await rpc('staging_issue_member_link', { p_actor: actor, p_member_id: member, p_link_hash: link }) === true,
        authorizeOwner: async (authorization) => {
          if (!authorization?.startsWith('Bearer ')) return null;
          const client = createClient(backend, publicKey, { auth });
          const { data, error } = await client.auth.getUser(authorization.slice(7).trim());
          if (error || !data.user) return null;
          return await rpc('is_active_owner_for_user', { p_user_id: data.user.id }) === true ? data.user.id : null;
        },
        verifyWalkin: (token) => walkinsEnabled
          ? verifyTurnstile(token, Deno.env.get('TURNSTILE_SECRET_KEY'), origin, 'walkin_request', deadline)
          : Promise.resolve('unavailable'),
        requestWalkin: (capability) => walkinsEnabled ? requestStagingCashWalkin(capability, call)
          : Promise.resolve({ status: 503, body: { error: 'WALKIN_UNAVAILABLE' } }),
      });
    return json(reply.body, reply.status, reply.device ? { 'x-gymforce-new-linked-device': reply.device } : {});
  } catch {
    return json({ error: 'ENTRANCE_UNAVAILABLE' }, 503);
  }
});

import { readIngressBody } from '../../supabase/functions/_shared/walkin-ingress.ts';

type Context = {
  request: Request;
  env: { STAGING_ENTRANCE_PROXY_SECRET?: string; STAGING_ENTRANCE_PUBLISHABLE_KEY?: string };
};

const origin = 'https://gymforce-staging.pages.dev';
const destination = 'https://yucmfsjvjskefrxfhtbd.supabase.co/functions/v1/staging-entrance';
const deviceCookie = '__Host-gymforce-staging-phone';
const devicePattern = /^[a-f0-9]{64}$/;
const noStore = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

function readDevice(cookie: string | null) {
  const matches = cookie?.split(';').map((value) => value.trim()).filter((value) => value.startsWith(deviceCookie + '=')) ?? [];
  return matches.length === 1 ? matches[0].slice(deviceCookie.length + 1) : '';
}

export async function onRequestPost({ request, env }: Context) {
  if (new URL(request.url).origin !== origin || request.headers.get('Origin') !== origin ||
    request.headers.get('Sec-Fetch-Site') === 'cross-site' || !env.STAGING_ENTRANCE_PUBLISHABLE_KEY ||
    !devicePattern.test(env.STAGING_ENTRANCE_PROXY_SECRET ?? '')) {
    return Response.json({ error: 'ENTRANCE_UNAVAILABLE' }, { status: 404, headers: noStore });
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
  let body: unknown;
  try { body = await readIngressBody(request, AbortSignal.any([signal, AbortSignal.timeout(2000)]), 4096); }
  catch { return Response.json({ error: 'INVALID_ENTRANCE_REQUEST' }, { status: 400, headers: noStore }); }

  try {
    const headers = new Headers({
      Origin: origin, 'Content-Type': 'application/json', apikey: env.STAGING_ENTRANCE_PUBLISHABLE_KEY,
      'x-gymforce-entrance-proxy': env.STAGING_ENTRANCE_PROXY_SECRET!,
    });
    const action = body && typeof body === 'object' && 'action' in body ? body.action : null;
    const device = readDevice(request.headers.get('Cookie'));
    if (action === 'check-in' && devicePattern.test(device)) headers.set('x-gymforce-linked-device', device);
    if (action === 'issue-link' || action === 'accept-registration' || action === 'find-registration') {
      const authorization = request.headers.get('Authorization');
      if (authorization) headers.set('Authorization', authorization);
    }
    const upstream = await fetch(destination, {
      method: 'POST', headers, body: JSON.stringify(body), signal, redirect: 'manual',
    });
    const responseHeaders = new Headers(noStore);
    const contentType = upstream.headers.get('Content-Type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return Response.json({ error: 'ENTRANCE_UNAVAILABLE', upstreamStatus: upstream.status }, { status: 503, headers: noStore });
    }
    const credential = upstream.headers.get('x-gymforce-new-linked-device') ?? '';
    if (upstream.ok && action === 'redeem') {
      if (!devicePattern.test(credential)) throw Error('Invalid device credential');
      responseHeaders.set('Set-Cookie', `${deviceCookie}=${credential}; Path=/; Max-Age=15552000; Secure; HttpOnly; SameSite=Strict`);
    }
    const payload: unknown = await upstream.json();
    return Response.json(payload, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    const phase = signal.aborted ? 'upstream_timeout' : error instanceof TypeError ? 'upstream_transport' : 'upstream_response';
    const diagnostic = error instanceof Error
      ? error.message.match(/\b(?:dns|tls|certificate|network|fetch|redirect|header|signal|abort|aborted|cross-origin|connection|URL|Request|timeout|terminated|disconnect|lost|owned|limit)\b/gi)?.map((word) => word.toLowerCase()).slice(0, 8)
      : undefined;
    return Response.json({ error: 'ENTRANCE_UNAVAILABLE', phase, diagnostic }, { status: 503, headers: noStore });
  }
}

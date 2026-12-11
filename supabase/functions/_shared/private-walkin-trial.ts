import { withBrowserCors } from './browser-cors.ts';
import { verifyTurnstile } from './turnstile.ts';

export const privateWalkinOrigin = 'https://private-walkin-trial.gymforce-staging.pages.dev';
export const privateWalkinBackend = 'https://yucmfsjvjskefrxfhtbd.supabase.co';

export function privateWalkinTrialGate({
  backend, proofDigest, expiresAt, turnstileSecret, handler,
}: {
  backend: string | undefined;
  proofDigest: string;
  expiresAt: number;
  turnstileSecret: string | undefined;
  handler: (request: Request) => Promise<Response>;
}) {
  const cors = withBrowserCors(privateWalkinOrigin, async (request) => {
    const reply = (status: number) => Response.json({ error: 'REQUEST_UNAVAILABLE' }, {
      status, headers: {
        'Cache-Control': 'no-store', Vary: 'Origin', 'Access-Control-Allow-Origin': privateWalkinOrigin,
      },
    });
    if (request.method !== 'POST') return reply(405);
    if (backend !== privateWalkinBackend || Date.now() >= expiresAt || !/^[a-f0-9]{64}$/.test(proofDigest)) {
      return reply(404);
    }
    const proof = request.headers.get('x-gymforce-trial-proof') ?? '';
    if (!/^[a-f0-9]{64}$/.test(proof)) return reply(404);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof)));
    let difference = 0;
    for (let index = 0; index < digest.length; index++) {
      difference |= digest[index] ^ parseInt(proofDigest.slice(index * 2, index * 2 + 2), 16);
    }
    if (difference) return reply(404);

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10000)]);
    const challenge = await verifyTurnstile(
      request.headers.get('x-gymforce-turnstile') ?? '', turnstileSecret,
      privateWalkinOrigin, 'walkin_request', signal,
    );
    if (challenge !== 'accepted') return reply(challenge === 'denied' ? 403 : 503);
    if (Date.now() >= expiresAt) return reply(404);
    if (signal.aborted) return reply(503);
    return handler(new Request(request, { signal }));
  });

  return async (request: Request) => {
    const response = await cors(request);
    if (response.status === 204 && request.method === 'OPTIONS') {
      response.headers.set('Access-Control-Allow-Headers',
        'authorization, apikey, content-type, x-client-info, x-gymforce-trial-proof, x-gymforce-turnstile');
    }
    return response;
  };
}

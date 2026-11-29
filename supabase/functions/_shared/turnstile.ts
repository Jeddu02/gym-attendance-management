const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export type ChallengeResult = 'accepted' | 'denied' | 'unavailable';
export type ChallengeAction = 'member_checkin' | 'walkin_request';
export function isLoopbackUrl(value: string | undefined): boolean {
  try { return ['localhost','127.0.0.1','[::1]'].includes(new URL(value ?? '').hostname); }
  catch { return false; }
}
export function localOnly(origin: string | undefined, backend: string | undefined): boolean {
  return isLoopbackUrl(origin) && isLoopbackUrl(backend);
}
export function splitChallenge(value: unknown): { body: Record<string, unknown>; token: string } | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const { turnstileToken, ...body } = value as Record<string, unknown>;
  if (typeof turnstileToken !== 'string' || !/^[\x21-\x7e]{1,2048}$/.test(turnstileToken)) return null;
  return { body, token: turnstileToken };
}
export async function verifyTurnstile(token: string, secret: string | undefined, origin: string | undefined,
  action: ChallengeAction, signal?: AbortSignal, transport: typeof fetch = fetch): Promise<ChallengeResult> {
  if (!secret?.trim() || !origin) return 'unavailable';
  let hostname: string;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' || parsed.origin !== origin || parsed.username || parsed.password) return 'unavailable';
    hostname = parsed.hostname;
  } catch { return 'unavailable'; }
  if (!/^[\x21-\x7e]{1,2048}$/.test(token)) return 'denied';
  // Keep the request bounded without relying on AbortSignal.any or browser
  // cache modes, which are not consistently supported by server runtimes.
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, 5000);
  let phase: 'transport' | 'response_json' = 'transport';
  const unavailable = (reason: 'request_aborted' | 'transport' | 'http_status' | 'response_json' | 'response_shape' | 'provider_internal' | 'provider_secret') => {
    // Fixed codes only; never log response bodies, tokens, secrets or errors.
    console.warn('TURNSTILE_UNAVAILABLE:' + reason);
    return 'unavailable' as const;
  };
  try {
    if (signal?.aborted) return unavailable('request_aborted');
    signal?.addEventListener('abort', cancel, { once: true });
    const response = await transport(VERIFY_URL, {
      method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({secret, response: token}).toString(),
      signal: controller.signal,
    });
    if (controller.signal.aborted) return unavailable('request_aborted');
    if (!response.ok) {
      // Numeric upstream status only; no provider body, headers or credentials.
      console.warn('TURNSTILE_HTTP_STATUS:' + response.status);
      return unavailable('http_status');
    }
    phase = 'response_json';
    const result: unknown = await response.json();
    if (controller.signal.aborted) return unavailable('request_aborted');
    if (!result || typeof result !== 'object' || Array.isArray(result)) return unavailable('response_shape');
    const r = result as Record<string, unknown>;
    if (r.success === false) {
      const codes = r['error-codes'];
      if (Array.isArray(codes)) {
        if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) return unavailable('provider_secret');
        if (codes.includes('internal-error')) return unavailable('provider_internal');
      }
      return 'denied';
    }
    if (r.success !== true) return unavailable('response_shape');
    return r.hostname === hostname && r.action === action ? 'accepted' : 'denied';
  } catch {
    return unavailable(controller.signal.aborted ? 'request_aborted' : phase);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

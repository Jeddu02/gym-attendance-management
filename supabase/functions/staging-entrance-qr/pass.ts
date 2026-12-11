const slotMs = 60_000;
const scanGraceMs = 30_000;
const tokenPattern = /^(\d{1,10})\.([A-Za-z0-9_-]{43})$/;
const encoder = new TextEncoder();

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decode(value: string) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/') + '='), (char) => char.charCodeAt(0));
}

export async function entranceSigningKey(secret: string | undefined) {
  if (!secret || !/^[A-Za-z0-9_-]{43}$/.test(secret)) return null;
  const bytes = decode(secret);
  if (encode(bytes) !== secret) return null;
  return crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function message(slot: number) {
  return encoder.encode(`gymforce-staging-entrance:v1:${slot}`);
}

export async function issueEntrancePass(key: CryptoKey, now: number) {
  const slot = Math.floor(now / slotMs);
  const signature = await crypto.subtle.sign('HMAC', key, message(slot));
  const refreshAt = (slot + 1) * slotMs;
  return { pass: `${slot}.${encode(new Uint8Array(signature))}`, refreshAt, expiresAt: refreshAt + scanGraceMs };
}

export async function verifyEntrancePass(key: CryptoKey, value: unknown, now: number) {
  const match = typeof value === 'string' && value.length <= 54 ? tokenPattern.exec(value) : null;
  if (!match) return false;
  const slot = Number(match[1]);
  if (String(slot) !== match[1] || now < slot * slotMs || now >= (slot + 1) * slotMs + scanGraceMs) return false;
  const signature = decode(match[2]);
  return encode(signature) === match[2] && await crypto.subtle.verify('HMAC', key, signature, message(slot));
}

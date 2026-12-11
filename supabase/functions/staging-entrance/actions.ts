import { normalizePhilippineMobile } from '../_shared/member-mobile.ts';
import { parseMemberRegistrationInput } from '../_shared/member-registration.ts';
import { isValidMemberId } from '../_shared/pin-enrollment.ts';
import { splitChallenge, type ChallengeResult } from '../_shared/turnstile.ts';
import { capabilityBytes } from '../_shared/walkin-recovery.ts';
import { verifyEntrancePass } from '../staging-entrance-qr/pass.ts';

const secretPattern = /^[a-f0-9]{64}$/;
const operationPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

type Registration = ReturnType<typeof parseMemberRegistrationInput>;
type Reply = { status: number; body: Record<string, unknown>; device?: string };
export type EntranceDependencies = {
  key: CryptoKey;
  now: () => number;
  register: (input: Registration, operationId: string) => Promise<unknown>;
  verifyWalkin: (token: string) => Promise<ChallengeResult>;
  requestWalkin: (capability: string) => Promise<Reply>;
  checkIn: (deviceHash: string) => Promise<unknown>;
  redeem: (linkHash: string, deviceHash: string) => Promise<boolean>;
  authorizeOwner: (authorization: string | null) => Promise<string | null>;
  findRegistration: (ownerId: string, mobile: string) => Promise<unknown>;
  acceptRegistration: (ownerId: string, reference: string) => Promise<unknown>;
  issueLink: (ownerId: string, memberId: string, linkHash: string) => Promise<boolean>;
};

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function newSecret() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

async function digest(domain: string, value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${domain}:${value}`))));
}

export async function handleStagingEntrance(value: unknown, device: string | null, authorization: string | null,
  dependencies: EntranceDependencies): Promise<Reply> {
  const invalid = { status: 400, body: { error: 'INVALID_ENTRANCE_REQUEST' } };
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return invalid;
  const input = value as Record<string, unknown>;
  const keys = Object.keys(input).sort().join(',');
  if (input.action === 'issue-link' && keys === 'action,memberId' && isValidMemberId(input.memberId)) {
    const owner = await dependencies.authorizeOwner(authorization);
    if (!owner) return { status: 403, body: { error: 'OWNER_ACCESS_REQUIRED' } };
    const link = newSecret();
    if (!await dependencies.issueLink(owner, input.memberId, await digest('staging-member-link', link))) {
      return { status: 409, body: { error: 'MEMBER_LINK_UNAVAILABLE' } };
    }
    return { status: 200, body: { link } };
  }

  if (input.action === 'redeem' && keys === 'action,link' && typeof input.link === 'string' && secretPattern.test(input.link)) {
    const credential = newSecret();
    if (!await dependencies.redeem(await digest('staging-member-link', input.link), await digest('staging-member-device', credential))) {
      return { status: 409, body: { error: 'MEMBER_LINK_UNAVAILABLE' } };
    }
    return { status: 200, body: { linked: true }, device: credential };
  }

  if (input.action === 'find-registration' && keys === 'action,mobile' && typeof input.mobile === 'string') {
    const owner = await dependencies.authorizeOwner(authorization);
    if (!owner) return { status: 403, body: { error: 'OWNER_ACCESS_REQUIRED' } };
    let mobile: string;
    try { mobile = normalizePhilippineMobile(input.mobile); } catch { return invalid; }
    const reference = await dependencies.findRegistration(owner, mobile);
    return isValidMemberId(reference) ? { status: 200, body: { reference } }
      : { status: 404, body: { error: 'REGISTRATION_UNAVAILABLE' } };
  }

  if (input.action === 'accept-registration' && keys === 'action,reference' && isValidMemberId(input.reference)) {
    const owner = await dependencies.authorizeOwner(authorization);
    if (!owner) return { status: 403, body: { error: 'OWNER_ACCESS_REQUIRED' } };
    const memberId = await dependencies.acceptRegistration(owner, input.reference);
    return isValidMemberId(memberId) ? { status: 200, body: { memberId } }
      : { status: 404, body: { error: 'REGISTRATION_UNAVAILABLE' } };
  }

  if (!['register', 'check-in', 'walk-in'].includes(String(input.action))) return invalid;
  const now = dependencies.now();
  if (!await verifyEntrancePass(dependencies.key, input.pass, now)) {
    return { status: 403, body: { error: 'SCAN_CURRENT_ENTRANCE_QR' } };
  }
  if (input.action === 'check-in' && keys === 'action,pass') {
    if (!device || !secretPattern.test(device)) return { status: 401, body: { error: 'PHONE_LINK_REQUIRED' } };
    const result = await dependencies.checkIn(await digest('staging-member-device', device));
    if (!result || typeof result !== 'object' || !('accepted' in result) || result.accepted !== true) {
      return { status: 409, body: { error: 'CHECKIN_UNAVAILABLE' } };
    }
    return { status: 200, body: { accepted: true, alreadyRecorded: 'alreadyRecorded' in result && result.alreadyRecorded === true } };
  }
  if (input.action === 'walk-in' && keys === 'action,capability,pass,turnstileToken' && typeof input.capability === 'string' && capabilityBytes(input.capability)) {
    const challenge = splitChallenge(input);
    if (!challenge) return invalid;
    const result = await dependencies.verifyWalkin(challenge.token);
    if (result !== 'accepted') return result === 'denied'
      ? { status: 403, body: { error: 'WALKIN_SECURITY_CHECK_REQUIRED' } }
      : { status: 503, body: { error: 'WALKIN_UNAVAILABLE' } };
    return dependencies.requestWalkin(input.capability);
  }
  if (input.action === 'register' && keys === 'action,fullName,mobile,operationId,pass'
    && typeof input.operationId === 'string' && operationPattern.test(input.operationId)) {
    let registration: Registration;
    try { registration = parseMemberRegistrationInput({ fullName: input.fullName, mobile: input.mobile }); }
    catch { return invalid; }
    const result = await dependencies.register(registration, input.operationId);
    if (!isValidMemberId(result)) return { status: 409, body: { error: 'REGISTRATION_UNAVAILABLE' } };
    return { status: 200, body: { reference: result, status: 'awaiting_desk_review' } };
  }
  return invalid;
}

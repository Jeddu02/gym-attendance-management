import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { stagingEntranceRequest } from '../lib/staging-entrance-request';
import { activeWalkin } from '../lib/walkin-recovery-store';
import { parseWalkinRequest } from '../lib/public-entry-contract';
import { TurnstileChallenge } from './TurnstileChallenge';
import { formatPhp } from '../lib/money';

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ?? '';

type Action = 'check-in' | 'register' | 'walk-in';
const messages: Record<string, string> = {
  SCAN_CURRENT_ENTRANCE_QR: 'This code has expired. Scan the current QR at the gym entrance.',
  PHONE_LINK_REQUIRED: 'Ask the Owner to link this phone before checking in.',
  CHECKIN_UNAVAILABLE: 'Check-in wasn’t accepted. Please speak with the Owner.',
  REGISTRATION_UNAVAILABLE: 'The registration couldn’t be submitted. Please speak with the Owner.',
  WALKIN_SECURITY_CHECK_REQUIRED: 'Complete a fresh security check and try again.',
  WALKIN_RATE_LIMITED: 'Walk-in requests are busy. Wait briefly, then retry the same request.',
  WALKIN_UNAVAILABLE: 'Walk-in requests are currently unavailable. Please speak with the Owner.',
};

export function RotatingEntrancePage() {
  const [pass] = useState(() => {
    const values = new URLSearchParams(window.location.hash.slice(1)).getAll('entry');
    return values.length === 1 && /^\d{1,10}\.[A-Za-z0-9_-]{43}$/.test(values[0]) ? values[0] : '';
  });
  const [action, setAction] = useState<Action>('check-in');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [walkinToken, setWalkinToken] = useState('');
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const [closedCapability, setClosedCapability] = useState<string | undefined>();
  const registration = useRef<{ fullName: string; mobile: string; operationId: string } | null>(null);
  const inFlight = useRef(false);

  useLayoutEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !pass || (action === 'walk-in' && !walkinToken)) return;
    if (action === 'walk-in' && !navigator.onLine) {
      setMessage('Walk-in requests need an internet connection. Reconnect and retry.');
      return;
    }
    let attemptedCapability: string | undefined;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const body: Record<string, unknown> = { action, pass };
      if (action === 'register') {
        const data = new FormData(event.currentTarget);
        const fullName = String(data.get('fullName') ?? '').trim();
        const mobile = String(data.get('mobile') ?? '').trim();
        if (registration.current?.fullName !== fullName || registration.current?.mobile !== mobile) {
          registration.current = { fullName, mobile, operationId: crypto.randomUUID() };
        }
        Object.assign(body, registration.current);
      }
      if (action === 'walk-in') {
        const attempt = await activeWalkin('cash', closedCapability);
        if (!attempt || attempt.paymentMethod !== 'cash') {
          setMessage('An earlier walk-in request needs review. Show it to the Owner before paying.');
          return;
        }
        attemptedCapability = attempt.capability;
        setClosedCapability(undefined);
        body.capability = attempt.capability;
        body.turnstileToken = walkinToken;
      }
      const result = await stagingEntranceRequest(body);
      if (action === 'register' && typeof result.reference === 'string' && result.status === 'awaiting_desk_review') {
        setMessage(`Show registration reference ${result.reference} at the desk and pay cash.`);
      } else if (action === 'check-in' && result.accepted === true) {
        setMessage(result.alreadyRecorded === true ? 'You already checked in today.' : 'Check-in recorded.');
      } else if (action === 'walk-in') {
        const request = parseWalkinRequest(result?.request, 'cash');
        if (!request) throw Error();
        setMessage(`Show reference ${request.id} at the desk and pay ${formatPhp(request.feePhp)} in cash.`);
      } else throw Error();
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (action === 'walk-in' && code === 'RECOVERY_CLOSED' && attemptedCapability) {
        setClosedCapability(attemptedCapability);
        setMessage('The previous request is closed. If you already paid, check with the Owner before paying again.');
        return;
      }
      setMessage(messages[code] ?? (action === 'walk-in'
        ? 'The result is uncertain. Retry the same request or speak with the Owner before paying.'
        : 'The result could not be confirmed. Please try again.'));
    } finally {
      if (action === 'walk-in') {
        setWalkinToken('');
        setChallengeAttempt((value) => value + 1);
      }
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <main className="login-page entrance-page">
    <section className="login-panel">
      <h1>Gym entrance</h1>
      {pass ? <>
        <div className="member-modal-actions" aria-label="Entrance options">
          {([['check-in', 'Member check-in'], ['register', 'Register'], ['walk-in', 'Walk in']] as const).filter(([value]) => value !== action).map(([value, label]) =>
            <button type="button" className="secondary-button" key={value} aria-pressed={action === value} disabled={busy}
              onClick={() => { setAction(value); setMessage(''); }}>{label}</button>)}
        </div>
        <form onSubmit={(event) => void submit(event)}>
          {action === 'register' && <>
            <div className="field"><label htmlFor="entrance-name">Full name</label><input name="fullName" id="entrance-name" autoComplete="name" maxLength={120} disabled={busy} required /></div>
            <div className="field"><label htmlFor="entrance-mobile">Mobile number</label><input name="mobile" id="entrance-mobile" type="tel" autoComplete="tel" maxLength={40} disabled={busy} required /></div>
          </>}
          {action === 'walk-in' && <p>Pay cash at the desk after getting your walk-in reference.</p>}
          {action === 'walk-in' && (siteKey
            ? <TurnstileChallenge key={challengeAttempt} siteKey={siteKey} action="walkin_request" onToken={setWalkinToken} />
            : <p role="status">{messages.WALKIN_UNAVAILABLE}</p>)}
          <button type="submit" className="primary-button" disabled={busy || (action === 'walk-in' && !walkinToken)}>{busy ? 'Please wait…'
            : action === 'register' ? 'Submit registration' : action === 'walk-in' ? (closedCapability ? 'Start a new visit' : 'Request walk-in') : 'Check in'}</button>
        </form>
        {message && <p role="status">{message}</p>}
      </> : <p role="status">Scan the current QR displayed at the gym entrance.</p>}
    </section>
  </main>;
}

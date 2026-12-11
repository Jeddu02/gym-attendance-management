import { useRef, useState, type FormEvent } from 'react';
import { stagingEntranceRequest } from '../lib/staging-entrance-request';

export function StagingRegistrationDesk({ onAccepted }: { onAccepted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reference, setReference] = useState('');
  const inFlight = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const mobile = new FormData(event.currentTarget).get('mobile');
    inFlight.current = true;
    setBusy(true);
    try {
      if (typeof mobile === 'string') {
        const data = await stagingEntranceRequest({ action: 'find-registration', mobile: mobile.trim() }, true);
        if (typeof data.reference !== 'string') throw Error();
        setReference(data.reference);
        setMessage('The pending reference is filled in. Verify it with the person at the desk before adding it.');
        return;
      }
      const data = await stagingEntranceRequest({ action: 'accept-registration', reference: reference.trim() }, true);
      if (typeof data.memberId !== 'string') throw Error();
      setMessage('Registration added to Members. Approve it, select a membership and confirm the cash payment at the desk.');
      setReference('');
      onAccepted();
    } catch {
      setMessage(typeof mobile === 'string' ? 'A pending registration couldn’t be found for that mobile number.'
        : 'Registration could not be added. Check the reference or search the member directory if the mobile number is already registered.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <section className="members-table-card purchase-form-card" aria-label="Review entrance registration">
    <form className="purchase-form" onSubmit={(event) => void submit(event)}>
      <label className="member-form-field">Entrance registration reference
        <input value={reference} onChange={(event) => setReference(event.target.value)} required maxLength={36} autoComplete="off" spellCheck={false} disabled={busy} />
      </label>
      <button type="submit" className="secondary-button" disabled={busy}>{busy ? 'Adding registration…' : 'Add to member directory'}</button>
    </form>
    <details className="purchase-form">
      <summary>Find a missing reference</summary>
      <form onSubmit={(event) => void submit(event)}>
        <label>Mobile number<input type="tel" name="mobile" required disabled={busy} maxLength={40} /></label>
        <button type="submit" className="secondary-button" disabled={busy}>Find pending registration</button>
      </form>
    </details>
    {message && <p role="status">{message}</p>}
  </section>;
}

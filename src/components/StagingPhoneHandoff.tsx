import { useRef, useState } from 'react';
import { stagingEntranceRequest } from '../lib/staging-entrance-request';

export function StagingPhoneHandoff({ memberId, name, onClose }: { memberId: string; name: string; onClose: () => void }) {
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState('');
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);

  async function issue() {
    if (!verified || inFlight.current || qr) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const data = await stagingEntranceRequest({ action: 'issue-link', memberId }, true);
      if (typeof data.link !== 'string' || !/^[a-f0-9]{64}$/.test(data.link)) throw Error();
      const destination = new URL('/link-phone', window.location.origin);
      destination.hash = new URLSearchParams({ link: data.link }).toString();
      const { toDataURL } = await import('qrcode');
      setQr(await toDataURL(destination.href, { width: 400, margin: 4, errorCorrectionLevel: 'M' }));
      setMessage('Have the member scan this private QR and tap Link this phone. The code expires in 15 minutes.');
    } catch (error) {
      setMessage(error instanceof Error && error.message === 'MEMBER_LINK_UNAVAILABLE'
        ? 'Confirm that the member has a current paid membership before linking this phone.'
        : 'The link could not be prepared. If the earlier request succeeded, creating a replacement will invalidate it.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <div className="member-modal-backdrop">
    <section className="member-modal" role="dialog" aria-modal="true" aria-labelledby="phone-handoff-title"
      onKeyDown={(event) => { if (event.key === 'Escape' && !busy) onClose(); }}>
      <div className="member-modal-heading">
        <h2 id="phone-handoff-title">Link phone for {name}</h2>
        <button type="button" className="modal-close" onClick={onClose} disabled={busy}>Close</button>
      </div>
      {qr ? <img src={qr} width={320} height={320} alt="Private one-time phone linking QR" style={{ maxWidth: '100%', height: 'auto' }} />
        : <>
          <label className="payment-evidence-attestation"><input type="checkbox" checked={verified} disabled={busy}
            onChange={(event) => setVerified(event.target.checked)} /> I verified the member’s identity in person.</label>
          <p>Creating a link removes any previously linked phone.</p>
          <button type="button" className="primary-button" disabled={!verified || busy} onClick={() => void issue()}>
            {busy ? 'Creating link…' : 'Create one-time link'}
          </button>
        </>}
      {message && <p role="status">{message}</p>}
    </section>
  </div>;
}

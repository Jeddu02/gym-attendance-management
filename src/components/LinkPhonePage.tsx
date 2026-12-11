import { useLayoutEffect, useRef, useState } from 'react';
import { stagingEntranceRequest } from '../lib/staging-entrance-request';

export function LinkPhonePage() {
  const [link] = useState(() => {
    const values = new URLSearchParams(window.location.hash.slice(1)).getAll('link');
    return values.length === 1 && /^[a-f0-9]{64}$/.test(values[0]) ? values[0] : '';
  });
  const [status, setStatus] = useState<'ready' | 'busy' | 'done' | 'failed'>(link ? 'ready' : 'failed');
  const inFlight = useRef(false);
  useLayoutEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, []);
  async function activate() {
    if (inFlight.current || status !== 'ready') return;
    inFlight.current = true;
    setStatus('busy');
    try {
      const result = await stagingEntranceRequest({ action: 'redeem', link });
      setStatus(result.linked === true ? 'done' : 'failed');
    } catch { setStatus('failed'); }
    finally { inFlight.current = false; }
  }
  return <main className="login-page"><section className="login-panel">
    <h1>Link this phone</h1>
    {(status === 'ready' || status === 'busy') && <button type="button" className="primary-button" disabled={status === 'busy'}
      onClick={() => void activate()}>{status === 'busy' ? 'Linking…' : 'Link this phone'}</button>}
    {status === 'done' && <p role="status">This phone is linked. Scan the gym entrance QR to check in.</p>}
    {status === 'failed' && <p role="status">The link couldn’t be used. Ask the Owner to check the link or issue a replacement.</p>}
  </section></main>;
}

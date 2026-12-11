import { useEffect, useState } from 'react';
import { getSupabaseClient } from '../lib/supabase';

export function RotatingQrDisplay() {
  const [running, setRunning] = useState(false);
  const [png, setPng] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!running) return;
    let active = true;
    let refresh: number | undefined;
    let expiry: number | undefined;
    const abort = new AbortController();

    async function refreshQr() {
      try {
        const { data, error } = await getSupabaseClient().functions.invoke('staging-entrance-qr', {
          body: { action: 'issue' }, signal: abort.signal,
        });
        if (error || typeof data?.pass !== 'string' || !/^\d{1,10}\.[A-Za-z0-9_-]{43}$/.test(data.pass) ||
          !Number.isSafeInteger(data.refreshAt) || !Number.isSafeInteger(data.expiresAt) ||
          data.expiresAt <= Date.now() || data.expiresAt - data.refreshAt !== 30_000) throw Error();
        const destination = new URL('/entrance', window.location.origin);
        destination.hash = new URLSearchParams({ entry: data.pass }).toString();
        const { toDataURL } = await import('qrcode');
        const image = await toDataURL(destination.href, { width: 640, margin: 4, errorCorrectionLevel: 'M' });
        if (!active) return;
        if (data.expiresAt <= Date.now()) throw Error();
        window.clearTimeout(expiry);
        setPng(image);
        setFailed(false);
        expiry = window.setTimeout(() => setPng(''), Math.max(0, data.expiresAt - Date.now()));
        refresh = window.setTimeout(() => void refreshQr(), Math.max(250, data.refreshAt - Date.now()));
      } catch {
        if (active) {
          setFailed(true);
          refresh = window.setTimeout(() => void refreshQr(), 5000);
        }
      }
    }

    void refreshQr();
    return () => {
      active = false;
      abort.abort();
      window.clearTimeout(refresh);
      window.clearTimeout(expiry);
    };
  }, [running]);

  function toggle() {
    setPng('');
    setFailed(false);
    setRunning((value) => !value);
  }

  return <section className="plans-module" aria-label="Rotating entrance QR display">
    <div className="plans-toolbar">
      <div><h2>Rotating entrance QR</h2><p>Keep this screen open at the gym entrance.</p></div>
      <button className="secondary-button" type="button" onClick={toggle}>{running ? 'Stop display' : 'Start display'}</button>
    </div>
    {png && <img src={png} width={320} height={320} alt="Scan to open the gym entrance" style={{ maxWidth: '100%', height: 'auto' }} />}
    {running && failed && <p role="status">The QR could not refresh. The display will retry.</p>}
    {running && !png && !failed && <p role="status">Loading entrance QR…</p>}
  </section>;
}

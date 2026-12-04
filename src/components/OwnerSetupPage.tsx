import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { createOwnerInvitationClient } from '../lib/supabase';

function invitationFromFragment() {
  const parameters = new URLSearchParams(window.location.hash.slice(1));
  const tokens = parameters.getAll('invite');
  return tokens.length === 1 && /^[A-Za-z0-9_-]{32,256}$/.test(tokens[0]) ? tokens[0] : '';
}

export function OwnerSetupPage() {
  const [invitation, setInvitation] = useState(invitationFromFragment);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [verified, setVerified] = useState(false);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);
  const invitedClient = useRef<ReturnType<typeof createOwnerInvitationClient> | null>(null);

  useLayoutEffect(() => {
    function clearFragment() {
      if (window.location.hash) {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      }
    }
    function receiveInvitation() {
      const next = invitationFromFragment();
      clearFragment();
      if (inFlight.current || invitedClient.current) return;
      setInvitation(next);
      setComplete(false);
      setMessage('');
    }
    clearFragment();
    window.addEventListener('hashchange', receiveInvitation);
    return () => window.removeEventListener('hashchange', receiveInvitation);
  }, []);

  async function acceptInvitation() {
    if (!invitation || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    let client: ReturnType<typeof createOwnerInvitationClient> | undefined;
    try {
      client = createOwnerInvitationClient();
      const { data, error } = await client.auth.verifyOtp({ token_hash: invitation, type: 'invite' });
      if (error || !data.session) throw new Error('Invitation verification failed');
      const authorization = await client.functions.invoke('owner-status', { method: 'POST', body: {} });
      if (authorization.error || authorization.data?.authenticated !== true ||
          authorization.data?.isActiveOwner !== true || authorization.data?.authorizationReady !== true) {
        throw new Error('Owner authorization failed');
      }
      invitedClient.current = client;
      setVerified(true);
    } catch {
      if (client) void client.auth.signOut({ scope: 'local' }).catch(() => {});
      setMessage('This invitation could not be verified. Ask your GYMFORCE administrator for help.');
    } finally {
      setInvitation('');
      setBusy(false);
      inFlight.current = false;
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = invitedClient.current;
    if (!client || inFlight.current) return;
    if (password.length < 12 || password.length > 72 || new TextEncoder().encode(password).length > 72 ||
        password !== confirmation) {
      setMessage('Use the same password in both fields. It must be at least 12 characters and at most 72 bytes.');
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) {
        setMessage(error.code === 'weak_password'
          ? 'Choose a stronger password and try again.'
          : 'The password change could not be confirmed. Try signing in or contact your GYMFORCE administrator.');
        return;
      }
      invitedClient.current = null;
      setComplete(true);
      void client.auth.signOut({ scope: 'local' }).catch(() => {});
    } catch {
      setMessage('The password change could not be confirmed. Try signing in or contact your GYMFORCE administrator.');
    } finally {
      setPassword('');
      setConfirmation('');
      setBusy(false);
      inFlight.current = false;
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="brand-mark">G</div>
        <h1>Create Owner account</h1>
        {complete ? (
          <p className="login-subtitle" role="status">Password set. Sign in with your invited email and new password.</p>
        ) : verified ? (
          <form onSubmit={savePassword}>
            <p className="login-subtitle">Set a password for your invited Owner account.</p>
            <div className="field">
              <label htmlFor="owner-setup-password">New password</label>
              <input id="owner-setup-password" type="password" autoComplete="new-password"
                minLength={12} maxLength={72} required disabled={busy} value={password}
                onChange={(event) => setPassword(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="owner-setup-confirmation">Confirm password</label>
              <input id="owner-setup-confirmation" type="password" autoComplete="new-password"
                minLength={12} maxLength={72} required disabled={busy} value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)} />
            </div>
            <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Set password'}</button>
          </form>
        ) : (
          <>
            <p className="login-subtitle">Owner setup requires a private invitation from your GYMFORCE administrator. Open the invitation in your email to continue.</p>
            {invitation && (
              <button type="button" className="primary-button" disabled={busy} onClick={() => void acceptInvitation()}>
                {busy ? 'Checking invitation…' : 'Accept invitation'}
              </button>
            )}
          </>
        )}
        {message && <p className="feedback" role="status">{message}</p>}
        <a className="login-link" href="/">Back to sign in</a>
      </section>
    </main>
  );
}

import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { OwnerSetupPage } from './components/OwnerSetupPage';
import { PinSetupPage } from './components/PinSetupPage';
import { EntrancePage } from './components/EntrancePage';
import { RotatingEntrancePage } from './components/RotatingEntrancePage';
import { LinkPhonePage } from './components/LinkPhonePage';
import { stagingRotatingEntrance } from './lib/staging-entrance';
import './style.css';

// eslint-disable-next-line react-refresh/only-export-components -- Application entrypoint is not a reusable component module.
const OwnerApp = lazy(() => import('./App').then((module) => ({ default: module.App })));
const path = window.location.pathname.replace(/\/+$/, '');
const trialEndpoint = import.meta.env.VITE_PRIVATE_WALKIN_TRIAL_ENDPOINT ?? '';
const stagingTrial = window.location.origin === 'https://private-walkin-trial.gymforce-staging.pages.dev'
  && import.meta.env.VITE_SUPABASE_URL === 'https://yucmfsjvjskefrxfhtbd.supabase.co';
const localTrial = import.meta.env.DEV && window.location.hostname === '127.0.0.1'
  && import.meta.env.VITE_SUPABASE_URL === window.location.origin;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {path === '/owner-setup' ? (
      <OwnerSetupPage />
    ) : path === '/pin-setup' ? (
      <PinSetupPage purpose="enrollment" />
    ) : path === '/pin-reset' ? (
      <PinSetupPage purpose="reset" />
    ) : path === '/link-phone' && stagingRotatingEntrance ? (
      <LinkPhonePage />
    ) : path === '/entrance' ? (
      stagingRotatingEntrance ? <RotatingEntrancePage /> : <EntrancePage />
    ) : path === '/private-walkin-trial' ? (
      (stagingTrial || localTrial) && /^private-walkin-trial-[0-9a-f]{10}$/.test(trialEndpoint)
        ? <EntrancePage privateWalkinEndpoint={trialEndpoint} />
        : <main className="login-page"><p role="status">Private walk-in test unavailable.</p></main>
    ) : <Suspense fallback={<main className="login-page"><p role="status">Loading GYMFORCE…</p></main>}><OwnerApp /></Suspense>}
  </StrictMode>,
);

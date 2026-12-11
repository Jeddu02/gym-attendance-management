import { stagingCashOnly } from './staging-payments';

export const stagingRotatingEntrance = stagingCashOnly &&
  window.location.origin === 'https://gymforce-staging.pages.dev' &&
  import.meta.env.VITE_STAGING_ROTATING_ENTRANCE === 'true';

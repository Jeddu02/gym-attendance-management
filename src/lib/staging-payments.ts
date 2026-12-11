// Enable together with the staging database's cash-only guard.
export const stagingCashOnly = import.meta.env.VITE_STAGING_CASH_ONLY === 'true' &&
  /^https:\/\/yucmfsjvjskefrxfhtbd\.supabase\.co\/?$/.test(import.meta.env.VITE_SUPABASE_URL?.trim() ?? '');

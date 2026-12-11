# Staging entrance rollout

The candidate targets only `gymforce-staging.pages.dev` and Supabase project
`yucmfsjvjskefrxfhtbd`. Use synthetic staging users and records.

1. Verify the staging endpoint and database migration role. The two SQL files
   require the explicit `gymforce.staging_project_ref` session setting, trigger
   permission on the two existing tables, and an authorized ability to assign
   the new tables and routines to their existing restricted roles. Apply
   `001-cash-only.sql` before `002-entrance.sql`. Confirm the existing routine
   grants and RLS, and verify that `anon` and `authenticated` cannot execute the
   new RPCs or read the new private tables.
2. Deploy the dedicated `staging-entrance-qr` and `staging-entrance` Edge
   Functions to **the staging project only**, using their application-level
   authorization for anonymous requests. The regular browser preflight tool
   covers the existing shared endpoints. Test these staged routes separately.
   Supply a random 32-byte base64url `STAGING_ENTRANCE_QR_SIGNING_KEY` and a
   separate random 32-byte hex `STAGING_ENTRANCE_PROXY_SECRET`. Use the
   existing staging-only mobile encryption and lookup keys. The action handler
   additionally requires `STAGING_ENTRANCE_ENABLED=true`.
3. Deploy the staging Pages build with its `functions` directory and the
   build flags `VITE_STAGING_CASH_ONLY=true` and
   `VITE_STAGING_ROTATING_ENTRANCE=true`. Give the Pages function the same
   proxy secret and the staging publishable key as
   `STAGING_ENTRANCE_PUBLISHABLE_KEY`. Keep the signing and proxy secrets out
   of Vite variables. Keep the legacy public check-in and walk-in switches off
   during the staged test so the rotating entrance is the tested public path.
4. Leave `STAGING_ENTRANCE_WALKINS_ENABLED` off apart from a separately
   authorized synthetic staging run with the reviewed walk-in admission and
   sweep in place. Exercise first and retried submissions, actual cash
   confirmation, and expiry. Public walk-in release remains gated.

Run `npm test` for the QR and proxy contracts. Run the SQL fixture with
`GYMFORCE_TEST_PGLITE_URL` pointing to the approved temporary PostgreSQL 17
runtime and `node --test tests/staging-entrance-db.test.mjs`. Those checks do
not substitute for the hosted staging migration and browser acceptance.

Render both SQL steps and the temporary staging grants in one transaction
with `node scripts/recovery/render-staging-cash-migration.mjs rehearse`. The
rehearsal ends in a rollback. Use the `tracked` mode with a migration runner
that wraps all statements and the history record in one transaction.

Apply `003-confirm-cash-and-activate.sql` through the tracked staging migration
runner. Wrap it in one transaction and set the same staging project marker.
Run `003-confirm-cash-and-activate-test.sql` on staging to exercise the real
ledger and membership routines with synthetic fixtures rolled back at the end.
Publish the compatible staging Pages build before replacing the
`owner-membership-payments` Edge Function. If the Edge Function needs to be
rolled back, redeploy its preceding staging bundle. Already confirmed payments
and finalized terms remain in the ledger.

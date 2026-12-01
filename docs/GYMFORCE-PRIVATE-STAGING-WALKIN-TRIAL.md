# Phase 6.1B private staging walk-in trial

Prepared on December 1, 2026, Asia/Manila. Target is GYMFORCE-Staging
(`yucmfsjvjskefrxfhtbd`). The Owner authorized preparation. The policy below is
proposed for the private synthetic trial. It is pending Owner approval for hosted
execution.

## Settings for review

| Control | Proposed setting for the private staging trial |
| --- | --- |
| Request body | Up to 2,048 bytes of uncompressed UTF-8 JSON. A slow body has 2 seconds within the 10-second Edge deadline. |
| Shared admission budget | 20 attempts in 10 seconds, 120 in 60 seconds, and 2,000 per UTC day. Requests that reach the trial admission step count, including malformed bodies, lookups, and replays. |
| Per-operation budget | 3-token burst, refill 12/minute. Lookups also consume from a 2-token burst that refills at 6/minute. These are refill rates. Initial bursts can allow more than the refill count in one minute. The 4,096 fixed buckets can collide. |
| Concurrent processing | At most 8 admitted operations across instances. A single operation has one active execution at a time. A lease expires after 15 seconds and a locked slot remains occupied until safe reclamation. |
| Database timeouts | Admission, binding, finish, and observation use 1 second for statements and 100 ms for locks. Execution uses 5 seconds and 500 ms. Use function-level settings for the five walk-in RPCs and verify behavior on the installed functions. |
| New requests and storage | Up to 10 new requests in a rolling minute and 10,000 retained replay bindings for this version. At capacity, existing requests remain recoverable and new creation is refused. |
| Request expiry | Walk-in requests expire after the existing 15-minute validity period. Retain replay bindings and payment, attendance, and audit history under the existing policy. |
| Maintenance | Sweep once a minute. Clear expired unlocked leases and aggregate rows older than 48 hours. Target a one-minute cleanup lag while the scheduler is healthy. Reclaim past-due items after recovery and surface scheduler downtime. |
| Alerts | Flag 20 or more limiter denials in one minute, any limiter outage, or five or more timeouts in one minute. Deduplicate by minute and category. Flag a missing heartbeat after three consecutive one-minute ticks through an independent monitor. |
| Alert destination and retention | Recommend one private, Owner-controlled inbox or channel. Send timestamp, category, and aggregate count only. Retain database counters and queued alerts for 48 hours. Flag failed delivery independently before expiry. The Owner chooses the destination and its retention before external delivery is configured. An internal staging sink can verify alert contents and deduplication. |
| Public errors | Return generic 429 with a five-second Retry-After for throttling and generic 503 for unavailability. Never log request bodies, identifiers, IP addresses, recovery capabilities, digests, or lease tickets in application telemetry. Review provider logs separately. |

## Preparation and execution order

1. Verify the project ref, reviewed Git commit, schema fingerprints, Edge
   inventory, and rollback steps. Confirm the public walk-in form and its
   recovery route are disabled. Record staging baselines for test-related counts
   with read-only queries. Use dedicated synthetic fixtures and an approved
   scratch environment or an approved quiet window for limit-boundary tests.
2. Render the two pinned SQL stages with
   `node scripts/recovery/render-walkin-install-review.mjs phase61` and
   `node scripts/recovery/render-walkin-install-review.mjs phase61b`. Review
   their rollback implications before applying either. These scripts render SQL.
   They do not connect to the database. The install changes legacy RPC
   permissions, so review the expected ACLs and restoration of the prior
   staging path as part of the trial.
3. Prepare a separate, short-lived staging test entry point with a limited,
   authenticated tester allowlist and staging project pin. It should invoke the
   same admission, binding, execution, finish, and observation logic as the
   reviewed handler. Keep the normal public configuration closed. Use a private
   test fixture or test transport to trigger network loss. Do not add a remote
   fault switch to the customer-facing endpoint.
4. Verify the maintenance caller can clear only the bounded ingress state and
   cannot read or mutate member, payment, attendance, or replay history. Verify
   monitoring independently detects missed ticks and failed alert delivery.
   Capture only aggregate evidence. Scheduler and alert delivery wiring are
   implementation items after settings approval. The current staging inspection
   found neither `pg_cron` nor `pg_net` enabled. Select and review a supported
   staging scheduler and delivery path before provisioning either.
5. Run the scenarios below, allowing budget windows to clear between ordinary
   workflow runs. Count effects using a separate database read. Stop on
   unexpected grants, accounting differences, or unclear outcomes and reconcile
   the last operation before retrying.
6. Revoke test access and remove temporary routes, credentials, and schedules.
   Restore the approved staging baseline where rollback is needed. Preserve
   recorded financial and attendance history, including synthetic trials in a
   shared staging instance. Use rollback or a disposable environment for cases
   that require an empty database afterward. Verify the public route is still
   disabled and capture the final inventory.

## Acceptance cases and evidence

| Scenario | Pass evidence |
| --- | --- |
| Access and browser challenge | Anonymous probe, wrong project, expired access, and wrong origin fail closed. Valid staged tester access and Turnstile pass while the normal public route remains closed. |
| Cash, GCash, and bank transfer | Each method creates one pending request without recording payment or attendance. Owner confirmation updates attendance and income once. A repeated confirmation leaves both totals unchanged. |
| Before commit interruption | Lookup finds no completed operation after a forced timeout. A same-operation retry creates exactly one request and binding. |
| After commit interruption | A lost response is followed by lookup of the original pending request. Same-operation retries preserve the original ID, payment choice, and expiry without another request. |
| Admission, concurrency, and data bounds | Exercise 20/21, 120/121, 2,000/2,001, eight/nine leases, keyed exhaustion/refill, rotating keys, same-operation races, and 2,047/2,048/2,049-byte payloads. Verify limits from separate requests and verify rejected calls do not create business records. |
| Isolation and timeout recovery | SQL errors are generic to the client. Actual RPCs cancel on held locks or deadline, preserve atomic business effects, and process a subsequent request after contention ends. Duplicate retry and request expiry remain separate cases. |
| Cleanup and alerting | Verify idle expiry, locked-lease preservation, concurrent sweeps, deduplication, delivery failure, missed ticks, recovery, and 48-hour expiry with controlled staging fixtures. Confirm payment, reporting, and replay records survive the sweep. |
| Final inventory | Private test access removed, expected privileges and deployment state verified, public walk-in remains disabled, and no production activity occurred. |

## Existing evidence and scope

Native PostgreSQL and local HTTP coverage exists in
`supabase/tests/public_walkin_ingress.sql`,
`supabase/tests/public_walkin_recovery.sql`, and
`supabase/tests/staging_walkin_payment_methods.sql`. The December 1 managed
staging trial used service-only temporary probes. PostgreSQL returned
`57014` for the 1- and 5-second statement probes and `55P03` for the
100- and 500-ms contested lock probes. An unlocked request succeeded after
contention. Both tiers passed again with the original gateway settings
restored. The temporary functions were removed. This evidence covers
representative gateway requests. The real hosted walk-in flow still needs
the private trial above.

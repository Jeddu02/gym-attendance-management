# Phase 6.1B private staging walk-in results

December 1, 2026, Asia/Manila. The approved trial ran only on
GYMFORCE-Staging (`yucmfsjvjskefrxfhtbd`). The test client used a temporary,
JWT-verified Edge endpoint guarded by a short-lived staging credential. It
invoked the reviewed admission, binding, recovery, finish, and observation
logic against the managed staging Data API. The public recovery endpoint and
Pages form remained disabled.

| Scenario | Observed result |
| --- | --- |
| Hosted SQL preflight | Both reviewed SQL stages applied in a rollback rehearsal. The actual staging database reconciled synthetic Owner confirmations for cash, GCash, and bank transfer. |
| Actual private HTTP requests | Each of the three methods returned 201. Lookup and repeated create returned 200 and the original request identity. Two simultaneous requests with the same operation key returned 201 and 200 for the same request. |
| Owner accounting | For each HTTP-created request, the staged Owner RPC recorded one payment and one attendance event and increased reported income by the request amount. Repeated confirmation retained the same payment and attendance identities. The confirmation transaction rolled back. |
| Interrupted before commit | A held operation lock was independently observed. The first create returned 503. Explicit retry with the same operation key returned 201. The intermediate lookup transport did not return a usable HTTP response, so that individual lookup assertion remains unverified on hosted staging. |
| Lost response after commit | A fault proxy received 201 from staging and closed the connection before returning a response to the caller. The caller saw a disconnect. Lookup and retry returned 200 and the same stored GCash request snapshot. |
| Gate and request bounds | A request without trial authorization returned 404, and a wrong origin returned 403. Valid lookup payloads at 2,047 and 2,048 bytes reached the lookup stage and returned the expected unknown-operation 404. A 2,049-byte body returned 400. |
| Rate and concurrency limits | A transaction with staged counter fixtures verified the admit/deny boundary at 20/21 in 10 seconds, 120/121 in a minute, 2,000/2,001 in a UTC day, and 8/9 concurrent leases. The counter fixtures rolled back. These are database limit tests rather than a capacity benchmark. |
| Automatic cleanup and alerts | Staging scheduled the cleanup once per minute. Scheduled runs succeeded and reclaimed an expired lease and a metric older than 48 hours. The private alert sink captured the expected threshold fixtures of 20 denials, one rate-limiter outage, and five timeouts. No external alerts were sent. |
| Missed heartbeat and recovery | A separate staging observer detected three missed one-minute cleanup ticks while the job was paused. After re-enabling the job, it observed a fresh successful run and a healthy heartbeat. |

The timeout settings were added to the five service-only walk-in routines in
staging. Admission, binding, finish, and observation use 1 second and 100 ms.
Execution uses 5 seconds and 500 ms. Existing role-level and project-wide
gateway timeout settings were preserved. Anonymous and ordinary authenticated
roles have no access to the `api` schema, and the service role has no execute
grant on legacy unkeyed walk-in creation.

The private endpoint verified access and exact origin with its staging test
credential. The hosted browser and physical Android results are recorded below.
Durable monitoring, an Owner-approved delivery destination, and external
notification failure handling remain open for a public rollout. Production was
untouched.

## Cleanup and remaining gates

The temporary private Edge endpoint, schedule, scheduler extension,
maintenance function, and test alert sink were removed. The regular
staging Edge inventory returned to 21 functions. The reviewed
service-only walk-in SQL and per-function limits remain in staging for
the next validation step. Six synthetic request records and their replay
bindings were preserved. Staging still had its original four attendance
records and zero walk-in allocations after rollback of the Owner tests.

Reclamation of an unlocked expired lease was verified. The hosted
concurrent maintenance check did not capture independent evidence that
the expired lease was held for the sweep, so that assertion remains open.

## Private browser candidate

The review branch adds a separate trial build that renders
`/private-walkin-trial` only on the exact preview origin
`https://private-walkin-trial.gymforce-staging.pages.dev`, paired with the
staging Supabase project. A development-only loopback configuration exercises
the same form with synthetic inputs. The separate preview origin keeps its
browser recovery records isolated from the public QR origin.

The browser requests the `walkin_request` Turnstile action and consumes a
fresh challenge for each create, lookup, or retry. Tester proof is entered
in the form and stays in memory. The private Edge wrapper checks the origin,
staging project, expiry, hashed tester proof, and Cloudflare hostname/action
before invoking the pinned admission and recovery handler. The 2,048-byte
JSON limit and ten-second processing budget still apply. The public route
and public bundle keep their existing release gates.

The Chrome fixture verified that the form waits for tester proof and a
challenge, preserves its operation after a lost response and page reload,
and recovers it with a new challenge without creating a second request.
The generated Edge bundle passed synthetic verifier tests, including
denial of member-check-in tokens and tokens for the public hostname.

Hosted browser acceptance requires the exact Cloudflare Pages preview and a
real Turnstile widget authorized for that hostname. Set the preview-only
`VITE_PRIVATE_WALKIN_TRIAL_ENDPOINT`, the staging Supabase URL and publishable
key, and the corresponding `VITE_TURNSTILE_SITE_KEY`. Keep the Turnstile
secret server-side. The renderer at
`scripts/recovery/render-private-walkin-trial.mjs` accepts the private Edge
slug, tester proof SHA-256 and expiration time in milliseconds. It assembles
the verified source into a staging-only deployment payload with JWT
verification enabled. Use a fresh short-lived tester code and remove the
temporary endpoint after the hosted test. No trial secrets belong in the
browser build, Git, URLs, or logs.

## Hosted browser and Android acceptance

On December 2, 2026 (Asia/Manila), live Turnstile passed on desktop and
physical Android. Android recovered the original reference after reloading
the page. The initial admission failure returned 503. The same-operation
retry returned 201 and the lookup returned 200. Staging recorded one request,
one operation binding, and zero payment allocations or attendance records.

The release candidate allows 2.5 seconds for the Edge-to-gateway admission
call. Staging retained the one-second database statement limit, 100 ms lock
limit, and ten-second overall request deadline. The private Android retest
recorded a single 201 on the first submission, with zero payments or attendance.
The local regression verifies that a delayed admission response preserves its
decision and that a stalled call fails closed without retrying or executing the
operation. Repeat the hosted check after idle intervals before public release.

The alert rules evaluated the original browser failure metric twice and
produced one internal unavailable alert in a temporary staging table. The
transaction rolled back. Scheduled delivery and independent delivery-failure
detection still need verification. The temporary walk-in endpoint was
disabled after each Android run, and public walk-in stayed closed.

## Monitoring candidate

The separate `supabase/recovery/phase61b/003-walkin-monitoring.sql` candidate
adds private maintenance, an aggregate alert table, and a read-only heartbeat.
It does not install an extension or schedule a job. The disposable PostgreSQL
17 rehearsal verified role restrictions, one alert per minute and category,
48-hour expiry, and detection and recovery of a stale or missing heartbeat
from a separate connection. Simulated scheduled runs preserved walk-in,
payment, and attendance counts.

For the hosted staging rehearsal, an authorized database administrator can
apply the candidate and schedule `SELECT private.run_walkin_maintenance()`
once per minute using Supabase Cron. Independently poll
`SELECT * FROM private.observe_walkin_maintenance()` from a separate
monitor, and flag both a stale heartbeat and an unreachable database.
Verify the job has succeeded, pause it for three minutes, verify the stale
signal, then resume it and verify the healthy signal. Use the internal alert
table for threshold checks. Remove the specific staging job at the end of
the trial. An external delivery destination and delivery-failure checks are
separate rollout requirements.

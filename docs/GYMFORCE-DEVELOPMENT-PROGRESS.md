# GYMFORCE development progress

Updated 2026-11-16, Asia/Manila. Current batch: local bug fixing and deployment
diagnostics. No production records, hosted settings or resources changed.
The November 10 acceptance and Git publication notes below remain historical
evidence. Existing drafts, unrelated edits and original migrations are preserved.

## Stabilization continuation — 2026-11-16

- Fresh public HTML/OPTIONS diagnostics reproduce four successful routes, seven
  successful preflights and 14 missing Edge endpoints (HTTP 404), including
  Payments and both walk-in endpoints. Production fixes remain deployment-gated.
- Owner supplied 20 migration versions; 17 local versions remain unrecorded.
  Owner's SQL Editor exposed only 51 valid/ready indexes, not the other 14
  catalog results. Object presence, definitions and hosted prerequisites remain
  unknown; no production catalog execution was performed by Codex.
- Prepared [SQL Editor variants](production-preflight/sql-editor/README.md):
  15 separate catalog SELECT files plus one marker file, exact output contracts,
  sanitized reporting template and offline validator. PostgreSQL 17/18 static
  checks pass; original approved SQL hashes are unchanged. Separate snapshots
  require renewed execution approval. Scripts 03–07 and deployments remain held.
- Rechecked lint/typecheck, 37 Node tests, source security, build, 103 Deno tests,
  21 Edge typechecks, all 37 synthetic migrations and nine database races.
  See [the current report](STABILIZATION-2026-11-16.md) for final browser results,
  environment startup failures, exact evidence boundaries and release handoff.
- No production SQL, migration, configuration change, financial/member write,
  commit, push or deployment. Existing source fixes and unrelated work preserved.

## Stabilization — 2026-11-11

### Read-only production verification package — awaiting Owner review

- Prepared [the manual SQL Editor guide](production-preflight/MANUAL-SQL-EDITOR-GUIDE.md)
  for Owner execution of approved scripts 01 and 02. It includes project/context
  confirmation, the reviewed identity excerpt, complete-file ordered execution,
  result-display and transaction-cleanup stop conditions, and a sanitized summary
  template. Both SQL files remain byte-for-byte unchanged. No production SQL was
  executed while preparing the guide; scripts 03–07 and all changes remain on hold.
- Owner subsequently authorized scripts 01 and 02 only, subject to verified
  production connection/role, unchanged SQL, ordered separate execution and
  private metadata handling. [The execution status](production-preflight/AUTHORIZED-01-02-STATUS.md)
  records that neither script started: the project link matches, but no matching
  database authentication is configured in the checked local paths. No database
  connection was attempted and no production transaction opened. The Supabase
  integration was offered but is not installed/connected. Catalog/role/object
  results remain UNKNOWN; scripts 03–07 and all production changes remain gated.
- Owner supplied 20 production migration versions, exactly matching the first
  20 local files. Seventeen local versions remain unrecorded; no production
  catalog query has been executed to determine which objects already exist.
- Prepared [the review package](production-preflight/README.md) with seven SQL
  files for catalog/signature/ACL/RLS inventory, 91 unrecorded-object markers,
  hardening input screens, migration-authority inspection and aggregate-only
  audit/registration/lifecycle/cash blocker checks. All SQL is available before
  Owner execution. The lifecycle/payment query is conditional on columns added
  by an unrecorded migration; absent prerequisites remain UNKNOWN.
- PostgreSQL 17 and 18 parser checks PASS for all seven files. AST safety checks
  PASS for 66 statements, limited to SELECT, local settings and read-only
  transaction wrappers. No SQL execution or production connection occurred.
- Identified a structural non-superuser ownership risk: hardening forbids
  reserved-role memberships and schema CREATE while transferring ownership.
  Actual hosted migration-role compatibility requires separately approved,
  isolated synthetic testing; catalog checks alone cannot certify it.
- Readiness checklist records the known migration/Edge gaps as FAIL and unrun
  hosted catalog, RLS, audit, lifecycle, backup and compatibility checks as UNKNOWN.
  No migrations, deployment, authentication/RLS/grant/membership changes or
  mutation-based compatibility tests were performed. Awaiting review/approval.

See [the stabilization report](STABILIZATION-2026-11-11.md) for confirmed source
defects, modified files, test evidence, exact deployment instructions and the
production acceptance checklist.

- Corrected preflight ordering in eight payment/walk-in/PIN/check-in handlers;
  unavailable services now return safe POST failures after valid-origin OPTIONS.
  Owner/Auth/SQL authorization and all release switches remain enforced.
- Payments refresh retries both history and payable purchases, with independent
  errors. Failed management lists no longer appear empty; Member directory has
  a dedicated retry control. Owner reads use safe status messages.
- Local API exposure and regression checks now match the approved `api`-only
  boundary. No SQL migration or business-rule change was needed.
- Added synthetic handler/preflight/error regressions, broader browser recovery
  coverage and a credential-free public HTML/OPTIONS diagnostic script.
- Verified 37 Node tests, 103 Deno tests, all 21 Edge entrypoints and the native
  database suite (37 migrations, final security assertions, nine races).
  Lint/typecheck/build, source-security checks and expanded production-browser
  tests also PASS, including all management navigation, failed-list recovery,
  mobile layout, QR/PIN and static-only PWA caches. The harness now waits for
  prompt-mode worker activation and navigation before checking document control.
- Live URL supplied: `https://gym-attendance-management.pages.dev/`. Public
  diagnostics confirm four HTML routes and seven function preflights succeed,
  while 14 required function endpoints are absent from the frontend-configured
  Supabase project. Payments, Owner Walk-ins and public walk-in creation each
  return gateway HTTP 404 / `NOT_FOUND` / `Requested function was not found`.
  This confirms a common deployment mismatch before application SQL executes.
- User confirmed `alxhytivwybjbkjjdsyn` is the intended production project.
  Applied migration versions and release authorization remain required.
  No push/deployment performed and no
  production end-to-end success is claimed. The report contains the revised
  deployment list and exact public diagnostics command.

## Approved scope

Owner-only management. No cancellation, freeze, checkout, refunds, free access,
member account/dashboard or automatic renewal. Owner approved 15-minute walk-in
requests, supervised one-use PIN flow preparation, documented corrections,
current-date presence review, daily drawer procedure, local QR dependencies and
the restricted PostgREST api RPC boundary. AGENTS.md records these approvals.
Local api exposure already existed; the latest approval confirms that boundary.

## Implemented and locally verified

- Restricted NOLOGIN executors, column grants, FORCE RLS and RPC-only access;
  13 forward migrations. API schema contains routines only; browser execution
  and direct service-role application-data grants denied.
- UTC audit serialization preserves compatible history and refuses incompatible
  legacy hashes without rewriting originals. Append-only financial/resolution
  history and atomic audit rollback checks.
- Owner approval, full-paid term finalization, Option A calendar dates, inclusive
  Manila expiry and consecutive early/lapsed renewal. No browser date authority.
- Default-disabled supervised PIN setup/reset and public online check-in:
  one-use links, KDF/dummy verification, explicit rate limits, credential-version
  recheck, private PIN fields and duplicate prevention.
- Walk-in fee versions and immutable 15-minute requests; atomic Owner receipt
  confirmation/attendance. Expired/mismatched money stays in receipt review.
- Actual-receipt verification, explicit whole-receipt allocation, immutable
  void/re-record links, affected eligibility invalidation and preserved history.
  Underpayments cannot combine into installments. Allocation preserves original
  receipt targets; retrying a void does not restore access. Still-verified money
  cannot be duplicated by a replacement receipt.
- Attested opening float and daily drawer close: verified cash including
  unallocated receipts, electronic exclusion, immutable receipt-ID snapshots,
  reason/evidence for variance and no automatic income changes.
- Immutable provisional claims and operation IDs; current paid physical presence
  only, stale/duplicate review, reasoned no-attendance resolution. Review handler
  defaults disabled. Persistent offline storage is NOT implemented while
  privacy/retention and queue parameters remain unapproved.
- Dashboard exact decimal money, confirmed-income date/method reports, Owner-only
  expiry reminders suppressed by consecutive paid renewal, attendance/audit
  history and loaded-data CSV exports (Excel-compatible, no native .xlsx).
- Search/pagination including payable purchases beyond 100 records, stale-response
  and uncertain-retry protection, responsive public/Owner UI and downloadable
  local HTTPS entrance QR. Owner app and QR library load separately.

## Verification actually completed

| Check | Latest result |
| --- | --- |
| npm.cmd run lint / typecheck / build | PASS. Final bundle uses separate Owner/QR chunks; no chunk-size warning. |
| npm.cmd test | PASS 34/34: source boundaries, CSV, QR, exact money and retry outcomes. |
| npm.cmd run test:security | PASS static regression checks, not runtime certification. |
| Deno shared tests / all Edge checks | PASS 102/102 and all 21 entrypoints; cached-only, node-modules-dir=manual. |
| scripts/test-database.ps1 | PASS all 37 migrations, phase behavior, rollback tests, final RLS/ownership/RPC-only invariants and nine deterministic two-session races. Synthetic PostgreSQL 18.6 Auth shim. |
| Concurrency races | PASS receipt recording, confirmation, token redemption, audit append, daily check-in, walk-in confirmation, reviewed allocation, claim confirmation and void-versus-check-in. Both blocked sessions observed before release. |
| Negative legacy audit refusal | PASS expected migration refusal; original hash/head/config preserved. |
| node scripts/test-browser.mjs --production | PASS isolated Chrome mobile Owner/public rendering, no overflow, PIN clearing, fragment removal, provisional walk-in, payable pagination and local QR preview. Synthetic Auth/API fixtures only; no external app requests. |
| Production PWA cache | PASS observed shell worker control and static-only cache entries; no API/Auth/PIN/entrance submissions cached. Real-phone installation/update acceptance remains open. |
| Dependency audit | Production: zero advisories. Full audit exit 1: 12 development findings (2 low, 10 moderate), none high/critical. No force upgrades applied. |
| git diff --check | PASS; normal Windows line-ending notices only. |

Latest native logs: .cache/security-test-408e440a41044ddd9a6eb3245f57cbad.
Latest production browser fixtures/screenshots:
.cache/browser-test-8e7f4aff-9370-4fb1-a512-18011ae4c894.
Synthetic clusters/servers stopped; generated DB credential files removed.
No live identities, member records or production financial data used.

## Remaining gates

- Persistent offline queue, retention/privacy acceptance, clock-drift policy and
  validation of the 24-hour triage threshold. Current online claim review is not
  a durable offline queue and does not claim historical attendance.
- Production PIN token/KDF/abuse parameters after shared-network, load and
  denial-of-service testing in the intended runtime. All relevant release
  switches stay disabled by default.
- Separate independent-eligibility resolution, mobile-change verification,
  security suspension grounds, and stale/post-close cash review procedures.
  Original invalidated history/closed snapshots must not be silently restored.
- Owner privacy/retention review, backup objectives/cadence/key custody and an
  actual isolated recovery drill before production data.
- Actual Supabase Auth/JWT/PostgREST/Edge and hosted role/migration-authority
  acceptance. Docker Engine/Desktop are unavailable locally; no installation or
  cloud resource is authorized. Native PostgreSQL 18 is not hosted PostgreSQL 17.
- Real-device PWA install/update, final security/release acceptance and separate
  deployment authorization. Dev-tool advisory remediation remains open.

Approximate development completion: **70%**, based on local feature coverage;
not a production-readiness percentage. Safe independent source implementation
and local acceptance for this batch are complete. Next work requires the above
policy/infrastructure gates rather than enabling services or inventing retention
rules. See [release readiness](RELEASE-READINESS.md) for concrete acceptance steps.

## Git publication preflight — 2026-11-10

Owner authorized one reviewed commit and a conditional push using the existing
GitHub repository, without changing hosted settings or applying cloud migrations.
Required lint, typecheck, 34 Node tests, source-security check and build passed.
Public/PIN/claim release switches remain disabled by default in server source.

Verified remote: https://github.com/Jeddu02/gym-attendance-management.git.
Local branch: master; pre-commit HEAD and remote master both ba2ff72.
Remote main also exists. GitHub's remote default is master, but this does not
verify the Cloudflare Pages production branch. Deployment metadata was not
available through public GitHub API access. Push is held until the actual Pages
branch is confirmed; do not infer it from the GitHub default or local tracking.

The publication scope excludes historical drafts, the older local harness,
generated evidence, caches, environment files and unrelated pre-existing work.
Only reviewed source, tests, forward migrations, lockfiles and safe documentation
are selected. No production Supabase resource or live workflow is enabled.

## Local sprint update ? 2026-11-19

See [the local candidate report](SPRINT-2026-11-19-LOCAL-RC.md) for fresh evidence,
modified files and blockers. Fixed malformed public walk-in success handling,
reset-token length mismatch and same-document PIN-link fragment/state handling.
Server authorization, finance/audit rules and release gates remain unchanged.

Fresh checks: lint/typecheck/build PASS; Node 45/45; Deno 105/105; Edge checks
21/21; recovery/integrity tests 21/21; native PG17.12 customer compatibility with
nine races and eleven legacy refusals PASS; production browser/PWA suite PASS.
Dev-mode browser smoke remains BLOCKED by Vite module response stalls;
real Android and hosted end-to-end acceptance remain unverified.

Uncommitted local candidate only. A02 PENDING OWNER DECISION. No production
connection, migration, role change, commit, push or deployment. Production NO-GO.
Initial scope remains Owner-only; no manager/front-desk, cancellation or checkout.

## Phase 5.6 stabilization - 2026-11-19

See [the stabilization report](SPRINT-PHASE-5-6-STABILIZATION.md) for the exact
inventory, commands, evidence and remaining gates. Resolved the development-only
Vite stall by excluding generated `.cache` browser/database artifacts from file
watching. Real CSS/SDK requests and source watch events pass; source watching
remains enabled. No application or database behavior changed in this phase.

Fresh checks: lint/typecheck/build/security PASS; Node 45/45; Deno 105/105;
Edge 21/21; recovery/integrity/hosted-package static tests 25/25; real Vite test
1/1; SQL Editor static validation PASS. Development and production browser
regressions PASS, including same-page replacement PIN links, stale-state clearing,
offline public submission blocking and static-only worker caches. No fresh PG
cluster was created; earlier PG17 runtime/race results remain historical evidence.

Local candidate ready for Owner code review. Android install/update/QR acceptance
and manifest icon compatibility remain open. A02 PENDING OWNER DECISION;
A03/A04/A07 and hosted end-to-end/recovery acceptance remain gated. No production
connection, SQL, migration, commit, push or deployment. Production NO-GO.

## Phase 5.7 Owner/Android review preparation - 2026-11-19

See [the review and acceptance record](SPRINT-PHASE-5-7-OWNER-ANDROID-REVIEW.md)
for the full inventory, severity findings, exact commands and physical checklist.
Fixed a confirmed High local-development exposure: generated `.cache` files
were HTTP-accessible despite being excluded from watching. Vite now denies
normal, @fs and raw-import access while retaining all installed default deny
rules; real CSS/SDK and source-event tests still pass. No private file was read
to reproduce the issue; only synthetic sentinels were used.

Fresh results: lint/typecheck/build/security PASS, Node 45/45, Deno 105/105,
Edge 21/21, recovery/integrity 25/25, Vite 1/1, diagnostic static validation PASS,
development and production browser suites PASS. Desktop Chrome Android UA/touch
emulation verifies manifest parsing (zero reported installability errors), network
interruption recovery, fresh offline navigation and a waiting worker update.
Actual Android install/WebAPK, keyboard, camera QR, cold launch and full two-version
update/cache retirement remain NOT VERIFIED. No camera/scanner subsystem added.

Local candidate GO for Owner code review only; no Owner approval presumed.
Existing public creation lost-response recovery and update-awareness limitations
are documented. PG runtime results remain historical. A02 continuing-ADMIN model
is PENDING OWNER DECISION; hosted evidence and recovery approvals remain gated.
Nothing staged, committed, pushed, deployed or changed in production. NO-GO.

## Phase 5.8 reliability and final acceptance preparation - 2026-11-19

See [the final acceptance preparation record](SPRINT-PHASE-5-8-FINAL-ACCEPTANCE.md).
Public walk-in creation now refuses another same-page attempt after any dispatched
request with an unverified outcome, including 503, malformed success or transport
failure. Feedback requires Owner review and warns against reload/tab duplicates.
No client-only idempotency guarantee, automatic retry or payment confirmation was
added. Server-supported recovery across reloads/devices remains an open gate.

Verified Owners now see a waiting-update notice and safe application instructions.
Updates use the natural close-all-app-windows lifecycle after operations finish;
no forced activation, reload or form reset. Mobile instructions, preserved form
state, Owner-only visibility and natural activation pass real browser regressions.

Fresh results: lint/typecheck/build/security PASS; Node 45/45, Deno 105/105,
Edge 21/21, recovery/integrity 25/25, Vite 1/1, diagnostic static validation PASS;
development/production Android-emulated browser suites PASS. Build has 9 static
precaches. No new PG environment or runtime test; earlier PG evidence is historical.

Local candidate GO for Owner code review only. Physical Android acceptance PENDING;
A02 continuing-ADMIN model PENDING OWNER DECISION. Hosted/recovery/operating gates
remain open. Existing changes preserved; no production connection/SQL, historical
migration edit, staging, commit, push or deployment. Production NO-GO.

## Phase 5.9 complete-system audit - 2026-11-19

See [the requirements and acceptance audit](GYMFORCE-PHASE-5-9-COMPLETE-SYSTEM-AUDIT.md).
Mapped approved Owner-only requirements to source, native SQL, handler and browser
evidence; staff/freeze/cancellation/expiry overrides remain excluded. Added an
actual second-browser-tab/reload probe documenting the unresolved public recovery
boundary, and a final SQL expiry/pre-activation boundary suite in the native runner.
No application behavior, authority model or historical migration changed this phase.

Fresh PG17.12/170012 customer-compatibility harness PASS: nine races, eleven legacy
refusals, two ownership rollback probes, ACL/default/inherited checks, final security
and new final eligibility boundary test. Actual SQL rows/assertions are separate
from mocked HTTP success. Server stopped; independent metadata checks found no
temporary credentials/postmaster.pid. Earlier phase runtime evidence stays historical.

Fresh lint/typecheck/build/security PASS; Node 45/45, Deno 105/105, Edge 21/21,
recovery/integrity 25/25, Vite 1/1, diagnostic static checks and both browser suites
PASS. Global unknown-outcome recovery still FAILS: another tab/reload can dispatch
another POST. No duplicate database commit is inferred from that browser fixture.

Full browser/Auth/Edge/PostgREST persisted workflows remain NOT TESTED: local Docker
daemon unavailable, PostgREST not in PATH, no qualified stack started. Physical
Android NOT TESTED/PENDING. Final local system acceptance NO-GO; candidate remains
reviewable. A02 PENDING OWNER DECISION; operating and hosted recovery/release gates
remain open. No production connection/SQL, commit, push, merge or deployment.

## Phase 6.0 public-request recovery contract - 2026-11-19

See [the proposed recovery contract](GYMFORCE-PHASE-6-0-PUBLIC-REQUEST-RECOVERY-CONTRACT.md).
Design and verification preparation only: traced actual creation, public parsing,
Edge error paths, Owner confirmation and final allocation/expiry safeguards.
Current creation assigns a fresh server UUID per accepted call; the existing
mount-local lock and global rate/fee locks do not enforce cross-tab/reload replay.

Proposed a versioned capability-keyed creation/lookup contract, immutable private
operation binding, canonical typed payload, atomic SQL replay/conflict handling
and atomic browser operation-slot coordination. Payment confirmation remains a
separate Owner-only operation. Same-key retry recovers the original provisional
snapshot; different anonymous keys cannot establish per-person uniqueness.
Expiry cannot revive/reprice requests; replay tombstones must outlive public
response availability. Storage/retention, abuse budgets, old-route retirement
and new schema/API scope require explicit Owner approval before implementation.

Specified 15 acceptance scenarios with persisted-state assertions, fault/race
tests, privilege/privacy boundaries and forward rollout/recovery gates. Those
tests are NOT RUN for the proposed contract; earlier runtime results remain
historical. This phase modifies documentation only, preserving all prior source
and diagnostic work. No SQL execution, connection, migration, API/runtime change,
commit, push, merge or deployment. Design ready for Owner review; implementation
and runtime acceptance NOT VERIFIED. A02 PENDING OWNER DECISION; production NO-GO.

## Phase 6.0A public-request recovery Owner decisions - 2026-11-19

See [the Owner decision package](GYMFORCE-PHASE-6-0A-OWNER-DECISION-PACKAGE.md).
Reviewed the Phase 6.0 contract, Phase 5.9 evidence and current public creation,
Owner confirmation, receipt allocation, uniqueness safeguards and regression
sources. Prepared three explicit decisions: A1 versioned operation-scoped API,
B1 minimal atomic IndexedDB capability slot, and C1 replay-evidence retention
through accepting-version retirement, with no purge in a local prototype.
Each includes alternatives, tradeoffs and exact proposed approval wording.

No policy period was invented: production/browser retention and disposal still
need Owner decisions. Expiry remains 15 minutes and cannot revive/reprice a
request. Different anonymous keys remain distinct operations; existing request,
receipt-operation and allocation constraints do not establish per-person or
real-world-receipt uniqueness. Additional identity/receipt rules need separate
approval, not silent implementation. Payment and attendance authority is unchanged.

Mapped all 15 recovery acceptance scenarios and defined separate L1-L6 local
implementation/test gates. Design acceptance alone authorizes neither code nor
SQL execution. All selections, signatures and local implementation authorization
remain pending. This phase changes only the decision package and this appended
entry; no runtime suites or SQL executed. Phase 6.1 implementation NO-GO pending
explicit decisions and local scope approval. A02 remains PENDING OWNER DECISION;
production NO-GO. No hosted connection, commit, push, merge or deployment.

## Phase 6.1 local recovery implementation - 2026-11-19

See [the implementation and verification report](GYMFORCE-PHASE-6-1-RECOVERY-IMPLEMENTATION.md).
The Owner explicitly authorized A1/B1/C1 and L1-L6 for isolated local work and
clarified that undefined D1/E1 labels add no scope. This supersedes earlier local
implementation HOLD entries, not the separate A02 trust decision or production
restrictions. A02 remains PENDING OWNER DECISION.

Implemented additive review SQL outside the historical migration directory:
immutable key/request binding, canonical fingerprint, serialized create/lookup,
atomic request/binding effects, scoped RPC/table permissions and FORCE RLS.
The candidate denies service execution of the old unkeyed creator; the keyed
executor still uses its unchanged business logic internally. All 37 historical
files and original approved source/diagnostic fingerprints are preserved.

Added versioned public Edge parsing/hashing/allowlisted responses, with a hard
loopback-backend restriction while all-attempt ingress design remains blocked.
Browser capability storage is atomic, project/version scoped and minimal; real
two-tab allocation, reload recovery and unavailable-storage refusal pass. Unknown
outcomes never rotate the key automatically or confirm payment/attendance.
No reset/purge, different-key person identification or production retention
period was invented. Shared-browser cleanup remains an Owner decision.

Fresh results: lint/typecheck/build/security PASS; Node 45/45 plus recovery 5/5;
Deno 109/109; 22/22 Edge checks; recovery/integrity 27/27; Vite 1/1; dev and
production/PWA browser suites PASS. Final native PG17.12/170012 run PASS: existing
nine races, 11 legacy refusals, two ownership rollback probes, ACL/defaults,
new replay/Owner races, expiry, pre-binding fault/hash preservation, connection
loss/timeout and unkeyed bypass refusal. Server stopped; cleanup evidence is in
the report. New additive DDL used the bootstrap test actor; customer/hosted
authority to apply it remains NOT VERIFIED.

The 15 recovery scenarios have 12 scoped PASS, two PARTIAL transport cases and
one BLOCKED all-attempt ingress case. Actual Auth/Edge/PostgREST/browser-to-SQL
integration and physical Android remain NOT VERIFIED. Local core GO for Owner
code review; complete integrated acceptance NO-GO. Production NO-GO. No hosted
connection/SQL, historical migration edit, commit, push, merge or deployment.

## Phase 6.1A ingress Owner decision package - 2026-11-19

See [the ingress decision package](GYMFORCE-PHASE-6-1A-INGRESS-OWNER-DECISION.md).
Documentation and review only, starting from local checkpoint `01ceeab` on
master. Inspected the actual recovery handler, shared body/CORS/key boundaries,
SQL candidate, creation limiter, capability storage and relevant acceptance tests.
The loopback checks at public-walkin-recovery/index.ts:13 and :21 remain intact.

Proposed independent committed admission before body parsing, separately charged
key/lookup budgets, bounded fixed-state concurrency leases and admission-required
service-only wrappers. Business request/binding effects remain atomic; downstream
rollback cannot refund prior admission. Explicitly distinguishes cheap preflight/
Origin/config rejection from counted POST attempts, and application work limits
from unverified upstream invocation/queue protection. No broad grants, new roles,
provider privilege assumption or A02 design change is authorized.

Prepared proposed T1-T9 numeric limits, privacy/abuse policy, threat analysis,
all-15-case acceptance mapping and separate I1/P1/L61B/V61B Owner decisions.
All new thresholds and authorizations remain PENDING. Prior Phase 6.1 results
are historical: #8 loss after commit and #9 timeout remain PARTIAL; #14 remains
BLOCKED. New ingress/runtime/persisted HTTP tests were specified, NOT RUN.
Official public provider/PostgreSQL documentation was researched without project
authentication; no hosted target or private evidence was accessed.

File-scope and whitespace checks PASS (`git diff --check`, including a separate
new-file check). Only this progress entry and the new decision package changed;
runtime source, SQL candidates, manifests, historical migrations and diagnostic
evidence remain unchanged. No SQL execution, environment, install, staging,
commit, push or deployment. Phase 6.1B implementation NO-GO pending explicit
architecture/threshold/privacy and local implementation/integration authorization.
A02 remains PENDING OWNER DECISION. Production remains NO-GO.

## Phase 6.1B local ingress implementation - 2026-11-19

See [the implementation/evidence record](GYMFORCE-PHASE-6-1B-INGRESS-IMPLEMENTATION.md).
The Owner explicitly accepted I1/T1-T9/P1 for synthetic local testing and separately
authorized L61B/V61B in the existing isolated PG17 environment, maximum eight
concurrent admitted operations. This supersedes the earlier local implementation
HOLD only. A02 remains PENDING OWNER DECISION; hosted permissions are not approved.

Implemented additive bounded admission state, independent attempt/key charges,
eight locked/generation-bound leases, service-only admitted business wrappers,
capacity refusal, ungated transport EXECUTE retirement and private aggregate
telemetry. Added actual byte/encoding/body deadlines and per-stage abort signals.
SQL refuses sessions lacking pre-existing bounded statement/lock settings. The
loopback restriction, original atomic recovery helper, C1 retention, historical
migrations, approved diagnostic hashes and business rules remain unchanged.

Fresh verification: lint/typecheck/security/build PASS; Node 45/45 plus ingress/
recovery 8/8; Deno 109/109, 22/22 Edge checks; recovery/integrity 27/27; Vite 1/1;
development and production/PWA browser fixtures PASS. Final PG17.12/170012
customer profile PASS: original nine races, 11 refusals, two ownership rollback
probes, Phase 6.1 recovery tests/races and new ingress SQL/concurrency checks.
Four runs included three corrected implementation/test failures; all servers
stopped and independent credential/PID metadata checks passed. Exact commands,
scopes, ignored evidence references and limitations are in the linked report.

Actual persisted Edge/PostgREST HTTP integration remains BLOCKED: missing local
components were not installed or replaced with mocks as proof. Scenarios #8/#9
remain PARTIAL; #14 now has scoped native/handler evidence but integrated
acceptance remains blocked. Full stress/clock/refill, idle cleanup scheduling,
alert delivery and physical Android acceptance remain unverified. Telemetry is
bounded/minimal but best effort; physical expiry during inactivity is not claimed.
Local source ready for Owner code review only. No staging, commit, push, deploy,
hosted connection or production operation. Production remains NO-GO.

## Phase 6.1B.1 — targeted local hardening, 2026-11-19

Corrected early body rejection cancellation and explicitly qualified the ingress
ownership/grant catalogs. Added actual-handler no-dispatch/cancellation probes,
same-session temporary catalog shadowing, separate drift versus consistent
capacity tests (last slot, replay, exhaustion, rollback), real two-session final
capacity/token contention, clock-relative refill/window/day-reset checks, lease
expiration under a held lock and same-slot stale-generation/ABA protection.
The additive manifest was updated; historical migrations, original diagnostic
hashes, financial rules and loopback restriction remain unchanged.

Fresh final verification: lint/typecheck/security/build PASS; Node 45/45 plus
recovery/body 10/10; Deno 109/109 and 22 Edge checks; recovery/integrity 27/27;
Vite 1/1; development and production browser fixture suites PASS. Final native
PG17.12 customer profile PASS, including 37 stages, 11 legacy refusals, two
ownership rollback probes, nine original races, two recovery races, six ingress
SQL PASS groups and strengthened ingress concurrency tests. Final evidence:
`.cache/security-test-f77394a9b4214f0297f06b976ed8fd82`. All five attempt
directories have no temporary credential files or live server PID. Initial
sandbox/fixture/synchronization failures are documented separately from final
PASS in `docs/GYMFORCE-PHASE-6-1B-INGRESS-IMPLEMENTATION.md`.

A concrete scheduler/alert/heartbeat proposal is documented, not installed.
Physical idle expiry and alert delivery remain non-operational. Persisted local
Edge/PostgREST HTTP acceptance remains BLOCKED; no components were installed.
Exact clock cutover/stress, provider cleanup, real Android and hosted authority
remain unverified. The 15-case matrix retains partial integration statuses;
local fixes do not establish complete acceptance. A02 remains pending.

Ten files edited in this hardening; four other pre-existing changes preserved.
Current candidate set remains 14 files (eight tracked modifications, six new),
index empty, HEAD unchanged. No staging, commit, push or deployment. Next:
Owner review, then separately authorized persisted HTTP and operational-control
qualification. Production remains NO-GO.

## December 1, 2026 release readiness

Phase A began with the staging branch at `6298d2e`, while default `master`
was at `5283e35`. The dedicated Turnstile branch at `585e518` contains the
same nine files as the deployed staging member-check-in v29 bundle. The
isolated review branch uses that descendant of the accepted staging build.
The default branch and the accepted staging branch were left at their existing
revisions. Review and CI are tracked in [draft PR #6](https://github.com/Jeddu02/gym-attendance-management/pull/6).

| Phase | Task | Status | Evidence | Blocker | Next action |
| --- | --- | --- | --- | --- | --- |
| A | Reconcile repository, Edge and database | Verified | Staging PostgreSQL 17.12, 37 recorded core stages, 21 Edge routes. Member check-in v29. Legacy walk-in request v25, Owner walk-ins v24. No hosted recovery/inlet RPCs. | Public staging showed the walk-in recovery hold. | Preserve the verified baseline and compare the deployment IDs at release time. |
| B | Phase 6.1 and 6.1B installation authority | Verified | Both rendered add-ons installed on disposable PostgreSQL 17.12 as non-superuser `postgres`, with synthetic provider ADMIN-only edges matching the staging metadata. Both native SQL suites passed. | Hosted application of this candidate is gated. | Verify the exact hosted baseline, approve the installation authority and qualify the runtime before applying. |
| B | Hosted public recovery Edge and ingress | Blocked | Current handler remains loopback-only. The staging Data API `authenticator` role lists `statement_timeout=8s` and `lock_timeout=8s`. Admission requires at most 1s/100ms and execution at most 5s/500ms. | Managed staging timeout probes passed. The actual hosted walk-in handler, policy thresholds, maintenance, and alerts still require qualification. | Review the private trial settings and verify cancellation/commit behavior, monitoring and Turnstile on the actual hosted flow. |
| C | Public walk-in UX and reconciliation | Blocked | Synthetic Chromium confirms a shared operation across tabs, uncertainty blocks resubmission, and malformed responses cannot become pending payment references. Native recovery and ingress suites pass. The three-method SQL fixture reconciles confirmed cash, GCash and bank transfer with attendance and income. | Hosted recovery must pass before the public form is enabled. | Test hosted synthetic cash, GCash and bank transfer, recovered requests and Owner-confirmed payment/attendance/report totals. |
| D | Duplicate check-in and Owner PIN status | Verified | `baf3d93` adds a success-only duplicate flag, generic denial and temporary failure feedback, and Owner-only PIN status/actions. `d8279a8` preserves historical fixtures and adds a focused PostgreSQL test. Chromium verifies fresh and duplicate UI feedback. | Hosted staging acceptance pending. | Apply the separately reviewed SQL, deploy the matching member Edge bundle and PWA, and smoke test using synthetic data. |
| E | Application, SQL and integration tests | Testing | 59 Node tests, 10 recovery/ingress handler tests, lint, TypeScript, production PWA build and source boundary checks passed. Production Chromium with synthetic APIs passed. Native PG17 replayed all 37 core stages and the new SQL. The 109 Deno tests and all 22 Edge type checks passed. The focused member feedback, PIN, provisional claims, receipts, cash, reporting and three-method walk-in SQL tests passed. | The old native historical membership fixture fails on its direct payment-allocation insert. Full hosted Auth/Edge/Data API/Android acceptance remains open. | Resolve the old historical fixture's allocation failure and finish hosted and device checks. |
| F | Staging release | Blocked | Cloudflare Pages live staging is `585e518` on `review/turnstile-entrance`, deployment `a6dba2d8-8f4e-42eb-af10-0b5a135ba2b2`. Pages skipped the review-branch previews. | Hosted recovery and full integration gates are open. | Perform staged rollout only from a pinned, fully qualified candidate. |
| G | Production release | Blocked | Production PostgreSQL 17.11, 20 recorded core migrations, seven Edge functions. All nine coordinated-package checks passed via read-only catalog validation. Seven production Edge version/hash/JWT tuples still match its rollback inventory. | No qualified staging release, fresh backup/restore, confirmed maintenance isolation or final written execution authorization. | Reconcile the coordinated package to the final staging commit and review the complete release before requesting approval. |

The code candidate `d8279a8` passed [offline validation](https://github.com/Jeddu02/gym-attendance-management/actions/runs/46582970845) and [isolated migration rehearsal](https://github.com/Jeddu02/gym-attendance-management/actions/runs/46582970787). The subsequent walk-in payment test commit `6b409e5` also passed [offline validation](https://github.com/Jeddu02/gym-attendance-management/actions/runs/46584029193) and the [isolated migration rehearsal](https://github.com/Jeddu02/gym-attendance-management/actions/runs/46584029196). The earlier rehearsal detected that a new assertion changed a generated review fixture. The candidate now uses a separate test file, and the generator reproduces the approved fixture and its pinned hash.

The present release is Owner-only. Manager and front-desk access, freeze and
cancellation are outside the repository's current release rules. Native
membership tests cover the supported approval, activation and renewal paths.
The historical fixture failure is kept separate from the successful synthetic
Owner operations. No real payments were used.

### Additive SQL and validation order

The 37 historical migrations and 19 generated compatibility artifacts
reproduce unchanged. The new member feedback SQL runs only after the core
baseline. It checks both routine bodies, owners, search paths and service-only
RPC boundaries. The Owner listing reuses the existing column-only read of
the credential's member ID. It returns one boolean per member. The earlier
Edge/PWA success contract continues to work during a coordinated rollout.

For the walk-in installer review candidates, render each stage with
`node scripts/recovery/render-walkin-install-review.mjs phase61` or
`node scripts/recovery/render-walkin-install-review.mjs phase61b`.
The renderer checks the pinned source hashes and prints SQL. Each stage adds
and removes the temporary schema and role authority inside its own
transaction. Phase 6.1 comes before 6.1B. Keep ingress disabled across both
transactions. Phase 6.1 retires the legacy service grant and Phase 6.1B retires
the intermediate grants. Reconcile catalog state before retrying any
ambiguous transaction, and verify ownership, RLS, effective ACLs and runtime
transport before Edge and frontend activation. After gate qualification,
validate all supported payment methods and refresh, before/after-commit loss,
retry, reporting and Owner reconciliation.

### Persisted HTTP runtime qualification

On disposable PostgreSQL 17.12 with PostgREST 16.6, a test login configured
with the staging role's 8-second defaults failed closed. The isolated gateway
then hoisted only the explicitly configured function settings, using a
`db-hoisted-tx-settings` list that included both `statement_timeout` and
`lock_timeout`. The actual admission RPC under a held row lock failed with
`55P03` in 108 ms, and an independent deadline fixture returned `57014`
in 154 ms. A subsequent admission through the same pool passed, while a
synthetic anonymous JWT was denied.

The real loopback Deno handler sent RPCs through this local PostgREST
instance. The fault proxy received a successful execute response from
PostgREST after transaction commit and discarded it before the Edge handler
received it. Edge returned 503. Lookup and create replay with the same
capability returned the identical GCash request. The disposable database
contained one pending request with zero payment allocations and zero
attendance rows for it. This test does not exercise managed staging,
Turnstile, commit loss before a durable result, multiple hosted Edge
isolates, or automated monitoring.

The [PostgREST configuration reference](https://docs.postgrest.org/en/stable/references/configuration.html#db-hoisted-tx-settings)
documents the gateway allowlist for request-level function settings.
Before adopting this path on managed staging, review whether the provider
allows preserving the existing hoisted settings while adding
`lock_timeout`. Limit the new function settings to the five ingress RPCs.
Keep live role defaults, schema exposure and grants within their approved
boundaries. Qualify the hosted settings and all fault cases while public
walk-in stays disabled. The Owner must approve the staging configuration
scope, hosted ingress thresholds, and the alert destination and retention
before public recovery is eligible for release.

### Managed staging timeout trial and private acceptance plan

The managed staging gateway passed both timeout tiers on synthetic,
service-only probes, including after the original gateway settings were
restored. A follow-up request succeeded after lock contention. The
temporary database probes and test Edge Function were removed, and the
original inventory was verified. The actual hosted walk-in RPCs,
automatic cleanup, and alert delivery remain pending. The proposed limits,
execution order, and evidence matrix are in the [private staging trial
plan](GYMFORCE-PRIVATE-STAGING-WALKIN-TRIAL.md).

### Hosted private walk-in acceptance trial

The Owner approved the staging-only trial and internal test alerts. Private
HTTP creation, lookup, and replay passed for cash, GCash, and bank transfer.
The actual staged Owner confirmation and income reconciliation passed in a
rollback transaction. Scheduled cleanup, aggregate alerts, and independent
missed-heartbeat detection passed. The trial infrastructure was removed.
Service-only walk-in SQL and six synthetic pending request records were
preserved. Public recovery and production remain closed. See the
[private staging results](GYMFORCE-PRIVATE-STAGING-WALKIN-RESULTS.md) for the
hosted assertions still open before public rollout.

### Coordinated production review

The November 26 coordinated package's five file checksums and backup script
syntax verified. Its production catalog script passed all nine checks in a
read-only transaction through the connected project. This does not verify
the Termux TLS session, quiescence, backup integrity on a new copy or a fresh
PostgreSQL 17 restore. The seven production Edge rollback entries match
their current bundle fingerprints. Source restoration and storage of a private
rollback copy still need review before maintenance.

The approved Data API maintenance strategy remains conditional on identifying
and stopping every writer, including Auth and administrative paths, direct SQL
clients, automation and queued/offline work. The production Pages site is `gym-attendance-management.pages.dev`, live at
`5283e35` on `master`, deployment `c006a70b-6100-447d-9a8b-76040438f84e`.
Both Pages projects use `npm run build` and output `dist`. The review-branch
previews were skipped on both projects. Reconfirm the rollback deployment ID
and branch controls during final preflight, and verify that
the returned API settings permit only the intended transports. Only after a
qualified staging release and final production authorization, establish the
maintenance window, confirm write quiescence, take and SHA-256 verify a fresh
encrypted backup plus a separate Owner-controlled copy, and rehearse restoring
it on disposable PostgreSQL 17. Verify migration history, data counts, Auth
coverage, ownership, RLS and recovery time before any production migration.
Then follow the reviewed core sequence, verify each journal entry and
effective grant, coordinate Edge and Pages versions, and verify reporting before
reopening. Keep a committed migration incident in maintenance while deciding
whether to apply a forward correction or authorize a separate restore.

Pages' public build settings require `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_TURNSTILE_SITE_KEY`.
Edge needs its project-supplied Supabase config and server-side `APP_ORIGIN`,
`TURNSTILE_SECRET_KEY`, `MEMBER_MOBILE_ENCRYPTION_KEY_B64`,
`MEMBER_MOBILE_HMAC_KEY_B64`, `PUBLIC_CHECKIN_LOOKUP_HMAC_KEY_B64`,
`DUMMY_PIN_HASH`, plus the reviewed PIN, check-in, offline and walk-in
flags and limits. Inventory names/presence with the Owner. Keep values out of
client bundles, source and logs. The old package's 21-Edge/38-history release
plan must be reconciled to any additional approved stages in the final
candidate. Release decision is **NO-GO**.

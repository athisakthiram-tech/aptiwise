# Atomic Cashfree webhook application — validated sandbox release

> Status update, 4 September 2026: migration `202609030001` is already applied
> to the linked Supabase project and its isolated production synthetic PostgreSQL
> validation passed. Do not reapply it. The application deployment remains
> sandbox-only until separately approved.

This is a narrow continuation of the payment audit, not another full audit. The earlier local fixes are preserved. No provider payment was created or modified by the database validation.

## Candidate change

Exactly one new migration: `supabase/migrations/202609030001_atomic_cashfree_webhook_application.sql`.

It adds one service-only `payment_webhook_applications` ledger, its primary/foreign keys, a payment/status uniqueness index and advisor/attempt ordering indexes, plus `apply_cashfree_webhook_event`. Existing tables, rows, RLS policies and quota triggers are not rewritten. The new ledger has forced RLS with no normal-user policies. Only service_role is granted table access and RPC execution; PUBLIC, anon and authenticated are revoked.

The handler still verifies raw-body signature, timestamp/version, provider plan/amount/currency and checkout binding before any trusted application. It now sends one RPC instead of three separately committed writes. Successful CHARGE events require a nonempty Cashfree `cf_payment_id`; authorization IDs are not treated as successful charge receipts. The RPC resolves the advisor from the stored binding rather than accepting an advisor ID argument.

## Transaction algorithm

1. Resolve the sandbox binding. Acquire transaction advisory locks in a fixed order: advisor, then payment ID when applicable. Lock/re-read the event and attempt. Recheck advisor identity, current claim token, PROCESSING status, unexpired lease, subscription identity and exact event timestamp after any lock wait.
2. Revalidate the stored INR49 monthly / INR499 yearly allowlist and decision semantics. ACTIVE requires PAYMENT_SUCCESS + CHARGE + SUCCESS + exact amount/currency + provider payment ID + a period end matching signed billing start plus the allowed IST interval. AUTH cannot produce an entitlement write. SQL does not claim to cryptographically verify a payload it never receives; that remains the trusted HTTP boundary.
3. Compare any prior payment receipt's binding and immutable billing data. A successful payment cannot apply again or be undone by a late failure for that same payment. Repeated failure status is a no-op; a later successful retry may transition that payment from failed to successful once. Uniqueness is per provider/environment/payment ID/status, with per-payment serialization enforcing binding and success precedence across status transitions.
4. Compare separate checkout and entitlement cursors in the application ledger. Ordering is `(provider event timestamp, event rank, C-collated event key)`. At equal timestamps, terminal lifecycle status=50, CHARGE success=40, failed/cancelled CHARGE=30, authorized=20, failed AUTH=15, pending/other=10. Existing pre-migration attempt timestamp/status provides a conservative boundary until a cursor exists. Older events can be recorded as processed without overwriting newer state.
5. Update checkout/provider state only when its cursor advances. AUTH observations do not downgrade an already ACTIVE checkout. Entitlement ordering is independent, so a newer authorization observation does not by itself supersede an earlier billing event after ledger initialization.
6. Only the currently bound paid subscription may revoke its entitlement. A newer checkout replaces an older paid binding only after a valid successful CHARGE; an abandoned newer checkout does not suppress existing renewals. Active period ends cannot shrink. Existing paid-period dates are retained on negative status updates for auditability.
7. Record application flags and mark the webhook PROCESSED in the same transaction. A token mismatch returns STALE_CLAIM without writes. Any error or lease expiry during application aborts the transaction, rolling back receipts, checkout, entitlement and completion together. Failed HTTP handling can request a retry lease with the existing token-checked failure RPC.

The prior race was: A's lease expires, B reclaims/applies/completes, A resumes and overwrites state before its completion fails. In this candidate A must acquire locks and validate its token BEFORE writes; if already running, its row/advisory locks prevent a reclaim or competing advisor application until commit/rollback. Distinct events serialize and compare fresh cursors under the same locks.

Transaction-level advisory locks last until transaction end: [PostgreSQL locking documentation](https://www.postgresql.org/docs/current/explicit-locking.html). All application writers must use this RPC; trusted administrator SQL and an old Worker version can still bypass that protocol.

## Tests and approval boundary

`tests/cashfree-atomic-db.mjs` is a real psql multi-connection harness, NOT a JavaScript concurrency model. It requires an already provisioned disposable PostgreSQL database on loopback named `aptiwise_test_*`, with the pending migration installed after approval. Configure `APTIWISE_TEST_DATABASE_URL` securely in the process environment; never paste it into chat or commit it. The harness does not load production environment files, apply migrations, or run Docker. It creates random synthetic identities/payment fixtures only in that disposable database, suppresses raw SQL errors/credentials, and cleans up only its fixture IDs.

Prepared checks: atomic successful charge, stale token after reclaim, payment-ID duplicate/replay, older failure after newer success, AUTH failure preserving entitlement, injected completion error rolling back all writes, two concurrent connections with a confirmed advisory-lock wait, and normal-role denial. The concurrency assertion tests equal-time failure vs success; the older-event test separately tests chronological supersession.

Additional prepared DB checks cover simultaneous duplicate payment deliveries, failed-then-successful retry with a late failure, and an invalid charge amount. There are 11 DB scenarios plus fixture cleanup.

In this workspace the harness exits BLOCKED before contacting any database because no disposable test connection is configured. Therefore PostgreSQL execution/concurrency is NOT yet certified. JavaScript tests cover argument construction, ranks, required charge identity and the absence of direct writes in the HTTP handler, in addition to the 30 earlier tests.

## Rollout and rollback (not executed)

- First approve/install the migration on a disposable database and pass the real DB suite; fix any execution failures before production approval.
- After separate production approval, back up and apply only the additive migration. Review that existing production counts/ownership are unchanged. The new Worker must not be deployed before this RPC exists; it fails closed if absent.
- Use an approved payment-ingress maintenance/drain window so old Workers that still perform direct writes cannot overlap with the transactional release. Keep provider retries available. No current production settings were changed here.
- Before any use, the unused additive objects can be removed with a separately reviewed rollback migration; existing advisor/payment rows are unaffected. No rollback SQL is included in the forward migration.
- After any use, retain receipts and ledger history. Pause/drain payment processing before rolling back application code; do NOT resume the known unsafe old write path or drop receipt history, which could permit replay. Deploy a corrected transactional handler before resuming. Never remove leads, profiles, quota counters, subscriptions or billing evidence as a rollback mechanism.

Overall: implementation candidate only. Approval to test the unapplied migration in an isolated PostgreSQL environment is required before declaring the transaction blocker verified fixed. The genuine scheduled sandbox subscription remains untouched.

## Local validation results

- TypeScript: PASS.
- Changed-file lint: PASS.
- Payment tests: 34/34 PASS.
- Vinext production build: PASS; existing route-classification/plugin timing notices only.
- `git diff --check`: PASS; local LF/CRLF notices only.
- Configured-secret/source scan: PASS (143 tracked/proposed files, zero findings).
- Browser privileged-secret scan: PASS (41 client files, zero findings).
- Pending migration destructive scan: PASS, no DROP/TRUNCATE/DELETE statements, no top-level data writes, no leads/profiles/activities/quota writes.
- Real PostgreSQL/concurrency tests: BLOCKED before any connection because `APTIWISE_TEST_DATABASE_URL` is absent; psql is also not available on PATH. No SQL migration was executed, even locally.
- Generated secret-bearing `dist/server/.dev.vars` removed after build; source environment files unchanged.

Only this continuation's source changes are the webhook route, `lib/cashfree/application.ts`, `tests/cashfree.test.ts`, the one new migration, `tests/cashfree-atomic-db.mjs`, and this document. All earlier reviewed uncommitted payment files remain preserved separately; pre-existing `scripts/` remains untracked and untouched.

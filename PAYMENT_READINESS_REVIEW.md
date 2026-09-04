# Cashfree payment readiness — local review, 3 September 2026

> Historical review: its transactional blocker was subsequently implemented by
> migration `202609030001` and passed isolated production synthetic PostgreSQL
> validation on 4 September 2026. See `ATOMIC_WEBHOOK_RELEASE.md` for the current
> release state. Do not use the older blocker text below as current rollout status.

No commit, deployment, migration, remote data write, provider request, or genuine webhook replay was performed in this continuation. The scheduled sandbox subscription is untouched. This is not approval for live payments.

## Interrupted work recovered

The initial diff contained exactly four tracked files: `app/api/payments/subscription-status/route.ts`, `components/payment-return-status.tsx`, `lib/cashfree/webhook.ts` (the fourth file), and `tests/cashfree.test.ts`. All edits were preserved and reviewed. The status API error handling was complete; decision logic, UI state coverage, and tests were incomplete. Billing dates had not been fixed. Existing untracked `scripts/` was left alone.

## Completed local fixes

- Activation now explicitly requires a CHARGE SUCCESS event, exact allowlisted plan/amount/currency, and matching event/provider/checkout binding. Existing route signature, timestamp, service-role, and claim checks remain unchanged.
- AUTH success/pending/failure/cancellation produces only an authorization/checkout decision, never an entitlement write. An AUTH success while the authoritative provider is BANK_APPROVAL_PENDING stays AUTH_PENDING. An already ACTIVE provider is not downgraded by a late AUTH failure.
- Period end is computed from signed `payment_schedule_date`, never initiation, checkout creation, event arrival, or the current clock. Missing/invalid/offset-less schedule dates fail closed. No fallback to a guessed date or mutable `next_schedule_date` is used. This is a deliberate compatibility restriction for the two periodic plans; a real CHARGE payload must verify the field before live approval.
- Monthly/yearly arithmetic preserves IST wall-clock time and clamps to the last valid target day (Jan31 to Feb28/29; leap day to Feb28). Replaying an identical scheduled charge computes an identical absolute end. This does NOT prove transactional exactly-once entitlement writes.
- Return-page messages distinguish authorization pending, authorized/payment pending, active, failed, cancelled, expired, and unavailable. They explicitly state INR1 authorization is not the INR49/499 plan payment. A pre-existing active entitlement is not portrayed as proof a new checkout was paid.
- Status database errors return 503 with private/no-store instead of 200 with misleading empty data. No auth/SEO/CRM/quota/RLS changes.

For example, a signed billing date of `2026-09-04T00:10:00+05:30` computes monthly end `2026-10-04T00:10:00+05:30`, or yearly end `2027-09-04T00:10:00+05:30`. This is an offline example, not a claim that the scheduled payment succeeded.

Cashfree's [subscription webhook reference](https://www.cashfree.com/docs/api-reference/payments/latest/subscription/webhooks) documents separate payment schedule/initiation dates, payment type, amount, currency and status. Using the signed schedule as the AptiWise entitlement anchor is the application policy implemented here; Cashfree does not calculate AptiWise entitlement dates for us.

## Remaining transactional blocker — separately proposed, NOT implemented

Location: `app/api/webhooks/cashfree/subscriptions/route.ts`, between the event claim, entitlement upsert, attempt update, and `complete_cashfree_webhook_event`. The applied SQL only fences ledger completion; it does not fence the preceding state writes.

### Concrete interleavings

1. Worker A claims E, reads state/provider data, then pauses beyond its 120-second lease.
2. Worker B reclaims E with a new token, writes entitlement and checkout state and completes E.
3. A resumes and writes its stale entitlement/checkout snapshot. Only afterward does its completion RPC fail due to the old token. The incorrect write is already committed. A third, newer event processed between B and A can have its state overwritten.

Distinct events E1/E2 for one advisor can also both claim successfully. Both read `last_event_at` before either updates it; newer success can be followed by a stale cancellation/failure, or an older period end can overwrite a newer end. Equal timestamps have no transactional tiebreaker. An AUTH event does not write entitlement after the local fix, but can still overwrite checkout status after a CHARGE event.

Existing protection: unique `(provider,event_key)` and atomic reclaim prevent two current claim owners for the same ledger event; processed/rejected events cannot be reclaimed; claim tokens reject stale completion. Absolute billing dates prevent simple repeated addition of another month. These protections do not serialize different events, protect writes outside the completion RPC, or deduplicate different event keys referring to the same payment. Current `complete` checks the token but not lease expiry when no reclaim has occurred.

Related ordering issue: treating the latest *created checkout* as the current billing subscription can suppress a genuine renewal from an older paid subscription merely because a newer checkout was abandoned. Timestamp-based dropping can also discard a valid delayed CHARGE. These need an explicit subscription-replacement and billing-event precedence policy, not a guess in this patch.

### Recommended separately reviewed database design

A database transaction/RPC is required to guarantee atomicity across the existing ledger, entitlement and checkout writes. A client-side preflight token check is insufficient.

- Add service-only `payment_charge_receipts`: provider, environment, provider payment ID, advisor ID, provider subscription ID, plan, amount, currency, billing start/end, event key, applied time. Use unique `(provider,environment,provider_payment_id)`; enforce the existing binding via FK/validated lookup. Store no body, signatures or customer payment credentials.
- Add service-only `apply_cashfree_webhook_event` accepting event key, claim token, provider payment ID, verified decision, billing fields and provider observation. In one transaction: lock a stable per-advisor row, lock event/attempt rows in a consistent order, verify the token/status/unexpired lease and event binding, revalidate DB plan/amount/currency, insert the receipt with conflict identity comparison, apply the approved monotonic billing/checkout ordering rule, and mark the event processed. No direct application upsert before/after this RPC.
- Different event keys for the same successful payment become no-ops for entitlement after validating identical immutable billing data. Inconsistent duplicates must fail closed. Newer billing periods must not be shortened by older deliveries. AUTH changes remain separate from entitlement.
- Persist a separate billing cursor/payment reference rather than reusing the last authorization/status timestamp. Define failed-charge retry ordering and cancellation/replacement policy before writing executable SQL. Use explicit rejection/no-op result codes for stale/unrelated events.
- Grant EXECUTE/receipt access only to service_role; revoke PUBLIC/anon/authenticated; enable/force receipt RLS without client policies. Preserve existing lead, quota, subscription RLS and triggers. No change to Cashfree signature validation.
- Add true multi-connection PostgreSQL tests for expired-lease stale writes, competing event kinds, payment-ID duplicates, same-timestamp ordering, retry/failure rollback, and cross-advisor denial. Current JavaScript lease-model tests are not PostgreSQL concurrency proof.

No proposed migration SQL was generated: policy/schema review is still required, and producing an apparently deployable migration would overstate readiness. This document is the separate approval proposal.

### Rollback plan for that future change

Take a verified encrypted backup and record schema/grants before rollout. Roll out new tables/RPC additively, then a reviewed Worker using it. If application rollback is required, pause payment intake/creation through an approved maintenance procedure and retain provider retries; do not silently revert to known-unsafe direct writes. Keep receipts and processed ledger rows intact for reconciliation. Only remove an unused new function/table after proving no dependent release or billing records require it, via a separately approved rollback migration. Never delete leads, existing advisor entitlements, or billing evidence to roll back code. No rollback was executed here.

## Validation boundaries

Focused tests are offline fixtures and local signature checks only, never sent to Cashfree or the deployed webhook. AUTH no-write assertions test the decision contract, not a live database mutation. Return-page tests exercise the exact pure message selector used by the component, not a browser screenshot. Existing 19 repository-wide shared-UI/hook lint findings are unrelated and untouched. No PostgreSQL concurrency test or genuine CHARGE test was run in this continuation.

The source scan checks tracked/proposed files (excluding pre-existing scripts), configured secret values and common credential patterns; browser scan checks generated client files for privileged values/names. This is a bounded scan, not proof no unknown secret can ever exist. Public Supabase publishable configuration is intentionally client-visible. Privileged admin imports are limited to server route handlers and protected by `server-only`.

Final validation:

- `npx tsc --noEmit`: PASS.
- Changed-file `npx oxlint` over the seven payment source/test files: PASS. The unrelated repository lint findings were not edited.
- `npm run test:payments`: 30/30 PASS (19 original and 11 added tests).
- `npm run build`: PASS. Vinext reports static route-classification limitations and plugin timing notices; no build failure.
- `git diff --check`: PASS (Git emits local LF/CRLF conversion notices).
- `node tests/payment-security-scan.mjs`: PASS, 139 source/proposed files and 41 client files scanned, zero findings; local environment ignored, no privileged NEXT_PUBLIC variable, sandbox config/source and server-only guards verified.
- Generated `dist/server/.dev.vars` removed after the build because it contains local runtime secrets; `.env.local` was unchanged. This generated artifact can be recreated by the local build and must never be shipped as a secret file.
- HEAD remains `4149b1ec2fd865802282b39c04c9f8219dcd6aff`. No commit/deployment/migration was performed.

Live payment readiness remains WARNING/BLOCKED on the atomic-application design, its real database concurrency tests, and genuine signed recurring-charge reconciliation.

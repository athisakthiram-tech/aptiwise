# AptiWise CRM ↔ Planner integration contract — architecture audit and draft

Audit date: 2026-09-20. CRM baseline: `94d808f525556da3edcf065277af219d4029abc9`, branch `main`.

**Status: documentation only; no integration infrastructure is implemented by this document.**

- **[EXISTING]** means verified in this repository, not a fresh production database inspection.
- **[PROPOSED]** means a design recommendation requiring agreement and separate implementation approval.
- **[UNKNOWN]** means not established from this audit. Planner source, deployment, authentication and CustomerPlan schema were not available.

The Planner capabilities described by the owner (31 LIC engines, strategies, frozen CustomerPlan, proposals, PDF/share and local drafts) are external requirements, not independently verified CRM capabilities. Claude Code must not treat proposed tables, endpoints or payloads below as deployed interfaces.

## 1. Repository architecture and evidence

**[EXISTING]** This is a React/TypeScript App Router application running on **Vinext**, not a conventional installed Next.js runtime. `next/*` imports are compatibility APIs supplied by Vinext. `package.json` does not declare a `next` dependency, so no Next.js runtime version is asserted.

Declared dependency ranges: `vinext ^1.0.0-beta.8`, `@vinext/cloudflare ^1.0.0-beta.6`, React `^19.2.8`, Vite `^8.2.2`, `@supabase/ssr ^0.12.5`, `@supabase/supabase-js ^2.112.4`; TypeScript `5.9.3`. These are package declarations, not a claim about every future resolved install. `package-lock.json` is the resolution authority.

| Source | Verified role |
|---|---|
| `package.json`, `package-lock.json` | ESM project, Node ≥22.13; Vinext dev/build and Cloudflare deployment commands |
| `tsconfig.json` | Strict TypeScript, bundler module resolution, React JSX, `@/*` → repository root, no emit |
| `app/` | File-system pages, route handlers and server actions |
| `app/actions/leads.ts`, `app/actions/auth.ts` | Server-side mutations with Zod validation |
| `components/lead-form.tsx`, `components/lead-editor.tsx`, `components/auth-form.tsx` | Client forms using React action state; mutations dispatched to server actions |
| `components/app-shell.tsx`, `components/ui/`, `app/globals.css` | Shared shell/UI and Tailwind-based styles; not a separate SPA API client |
| `lib/supabase/` | Cookie-aware server client, browser factory, trusted service-role client, types/environment |
| `lib/auth.ts`, `proxy.ts` | Identity guard and cookie-refresh proxy |
| `lib/lead-details.ts`, `lib/formatters.ts` | Optional customer validation, derived age, IST formatting/input conversion |
| `supabase/migrations/` | Versioned PostgreSQL schema, triggers, policies and trusted payment RPCs |
| `tests/` | Focused Node tests and payment DB validation tooling |
| `vite.config.ts`, `wrangler.jsonc` | Vinext/Cloudflare plugin and Worker configuration |

Pages such as lead detail are server components which query Supabase, then pass needed data to client form components. There is no comprehensive repository/service abstraction: pages and actions query Supabase directly, with small domain helpers in `lib/`.

**[UNKNOWN]** Current production schema drift, migration ledger and current deployed Worker version were not queried. Two pre-existing local analytics deployment-fix edits were present during this audit; they are not part of this document's commit. Repository presence is not proof that analytics is deployed.

## 2. Authentication and canonical advisor identity

**[EXISTING]** Canonical advisor ID is **`auth.users.id` (UUID)**. It is not an email, phone, full name, profile-generated ID or Planner-local identity.

- Signup (`app/actions/auth.ts`): validates full name/email/password, trims and lowercases email, calls `supabase.auth.signUp`, writes `full_name` user metadata and sets email redirect to `/auth/confirm`. A returned session redirects to `/dashboard`; otherwise the UI shows neutral verification guidance. Ambiguous responses deliberately do not prove email existence.
- Login: server action calls `signInWithPassword`; successful login redirects to `/dashboard`. Auth rate-limit and invalid-credential errors have separate safe messaging.
- Logout: server action calls `signOut`, then redirects to `/login`. Successful password reset uses `updateUser`, followed by global sign-out and a login redirect.
- Recovery: `resetPasswordForEmail` redirects through `/auth/confirm?next=/reset-password`. The confirmation handler supports PKCE code exchange, token-hash OTP verification and a legacy fragment-to-POST bridge. Its POST validates the origin and session; it is **not** a general integration token exchange endpoint.
- `app/auth/confirm/route.ts` allows only `/dashboard` and `/reset-password` as `next` destinations. Planner return URLs are not currently supported there.
- `lib/supabase/server.ts` uses `createServerClient` and `next/headers` cookies. Cookie writes can fail in server-component rendering; proxy/action/handler boundaries persist cookies where permitted.
- `lib/supabase/cookies.ts`: path `/`, SameSite `lax`, Secure in production; no explicit cross-domain cookie Domain. Do not assume HttpOnly or cross-app cookie sharing from these options.
- `proxy.ts` calls `getUser`, propagates refreshed cookies and sets private/no-store responses for its configured paths: dashboard, leads, follow-ups, login, signup, forgot/reset password. It does not itself authorize lead ownership or redirect every unauthenticated request.
- `requireAdvisor()` (`lib/auth.ts`) calls authoritative Supabase `getUser()` and redirects invalid/anonymous sessions to `/login`. Protected CRM pages/actions use it. `full_name` metadata supplies display text only; it must not grant privileges.
- `lib/supabase/client.ts` contains a browser client factory, but the inspected CRM forms use server actions rather than browser identity queries. No current Planner/browser SSO integration was found.
- `handle_new_user` and `on_auth_user_created` in the initial migration insert `profiles(id, full_name)` from the new Auth user. `profiles.id` references the same Auth UUID. This trigger runs on user creation, not necessarily email confirmation.

**[UNKNOWN]** Live Auth dashboard settings, email templates, session lifetimes and Planner Auth provider/project are not inferred from source. They must be checked before choosing SSO.

## 3. Schema inventory

**[EXISTING]** The following are application tables defined by the migrations. `auth.users` is Supabase-managed and referenced, not created by this repository. RLS entries describe migration definitions, not a live policy inspection.

| Table / purpose | Primary key | Ownership and foreign keys | Important columns | RLS / access |
|---|---|---|---|---|
| `profiles` — advisor profile | `id` UUID | `id → auth.users.id`, delete cascade | `full_name`, `created_at` | Enabled; authenticated own SELECT/UPDATE only; creation via trigger |
| `leads` — full CRM prospect/customer lifecycle | `id` UUID, `gen_random_uuid()` | `advisor_id → auth.users.id`, cascade | Exact fields in §4 | Enabled; own SELECT/INSERT/UPDATE/DELETE; owner-forcing and update-time triggers |
| `activities` — lead event/history | `id` UUID, generated | `lead_id → leads.id`, cascade; `advisor_id → auth.users.id`, cascade | `activity_type`, `note`, `created_at` | Enabled; own reads/deletes; writes additionally require owned parent lead |
| `subscriptions` — current paid entitlement, despite legacy name | `advisor_id` UUID | `advisor_id → auth.users.id`, cascade | `plan`, `status`, `current_period_end`, `provider`, unique `provider_subscription_id`, creation/update times | Enabled + forced; own SELECT only; trusted writes |
| `lead_quota_counters` — transactional stored-lead count | `advisor_id` UUID | `advisor_id → auth.users.id`, cascade | `lead_count`, `updated_at` | Enabled + forced; no advisor direct grants/policies; trusted quota functions |
| `payment_subscription_attempts` — retained recurring-checkout bindings | `id` generated UUID | `advisor_id → auth.users.id`, cascade | provider/environment, logical/provider plan, unique provider subscription ID, statuses, amount/currency, interval, event and creation/update times | Enabled + forced; own SELECT; service-role writes |
| `payment_webhook_events` — claim/replay ledger | `(provider,event_key)` | No advisor FK; subscription ID is text, not a declared FK | type, payload hash, event time, processing status, lease/claim token, attempt count, error code, processing/creation times | Enabled + forced; service-role only; no raw payload stored |
| `payment_webhook_applications` — recurring application decisions | `(provider,event_key)` | composite FK to webhook events (restrict); attempt FK to recurring attempts (cascade); advisor FK to Auth (cascade) | environment, subscription/payment IDs, event rank/time, decision/status, amount, billing bounds, applied flags/time | Enabled + forced; service-role only; payment dedup index |
| `payment_order_attempts` — current PG one-time order bindings | `id` generated UUID | advisor FK to Auth (cascade) | environment, logical plan, merchant/provider order IDs, status, expected amount/currency, event/creation/update times | Enabled + forced; own SELECT; service-role writes |
| `payment_gateway_applications` — one-time payment application ledger | `id` generated UUID | attempt FK to orders and advisor FK to Auth (default no-action deletion); event key is not a declared FK | environment, merchant/payment IDs, status, amount/currency, payment time, period bounds, applied flag/creation time | Enabled + forced; service-role only; unique environment/payment and provider/event keys |

There are **no repository-defined `customers`, `prospects`, `follow_ups`, `policies`, `renewals`, `quotations` or `planner_plans` tables**. Quotation/conversion are lead stages, not policy issuance or proposal documents. Payment subscriptions are advisor access entitlements, not customer insurance policies.

Migration evidence (all files under `supabase/migrations/`):

1. `202608310001_initial_schema.sql`: profiles, leads, activities; ownership/RLS/profile triggers.
2. `202609010002_free_plan_entitlements.sql`: subscription state, quota counters/triggers and grants.
3. `202609020001_cashfree_sandbox_subscriptions.sql`: recurring attempts and webhook claims.
4. `202609030001_atomic_cashfree_webhook_application.sql`: decision ledger and fenced atomic RPC.
5. `202609040001_cashfree_environment_support.sql`: replacement environment-aware RPC; no new CRM table.
6. `202609050001_cashfree_pg_one_time_payments.sql`: PG tables, application RPC and entitlement/quota integration.
7. `202609050002_fix_cashfree_pg_entitlement_reference.sql`: qualifies RPC references; no new table.
8. `202609070001_optional_lead_details.sql`: nullable personal/planning-adjacent fields, initially annual income.
9. `202609080001_finalize_lead_details.sql`: occupation/monthly income and guarded removal of unpopulated annual income. It does not convert annual into monthly income.

## 4. Exact lead/customer model

**[EXISTING]** `leads.id` is the canonical CRM customer reference for this integration. A converted customer is the **same row** with `stage='CONVERTED'`. “Prospect” has no distinct stored entity. No phone/email uniqueness or person-wide merge identity is declared; the same person can have multiple lead records.

| Column | Type / nullability / constraints |
|---|---|
| `id` | UUID PK, generated |
| `advisor_id` | UUID NOT NULL, Auth FK, default `auth.uid()` and owner trigger |
| `name` | text NOT NULL, length 2–120 |
| `phone` | text NOT NULL, length 7–24; action validates phone characters, not canonical E.164 |
| `stage` | `lead_stage` NOT NULL, default `NEW_LEAD` |
| `next_follow_up` | nullable timestamptz; current scheduled instant only |
| `notes` | text NOT NULL, default empty, max 5000 |
| `created_at`, `updated_at` | timestamptz NOT NULL, default now; update trigger for latter |
| `date_of_birth` | nullable date; action rejects invalid/future DOB; age derived, not stored |
| `address`, `occupation` | nullable text, max 5000 |
| `family_size` | nullable positive integer; not defined as dependant count |
| `monthly_income` | nullable numeric(14,2), nonnegative, excludes NaN, max 999999999999.99; action enforces ≤2 decimal places; INR in UI/business meaning |
| `previous_lic_policies`, `other_policies` | nullable multiline text, max 5000 each; not structured cover/investment records |

Stages: `NEW_LEAD`, `CONTACTED`, `CALL_LATER`, `QUOTATION_GIVEN`, `DECISION_PENDING`, `CONVERTED`, `NOT_INTERESTED`.

No customer email, stored age, annual income in final schema, investment total, sum assured, goal, risk profile or budget column exists. `lib/supabase/types.ts` and `lib/lead-details.ts` reflect the final model. `ageFromDob` uses an IST as-of calendar date; Planner's insurance age basis (last/nearest/next birthday) is **[UNKNOWN]** and must not be substituted silently.

Follow-ups are represented by `leads.next_follow_up`; no completion flag/history table exists. Actions record `LEAD_CREATED`, `STAGE_CHANGED`, `FOLLOW_UP_SCHEDULED`, `NOTE_ADDED` activities. Activities are not immutable audit records and cascade away with a deleted lead. Scheduling on initial creation need not produce a separate scheduling activity. No policy/renewal workflow beyond these fields can be promised to Planner.

## 5. Ownership and exact CRM RLS model

**[EXISTING]** The actual FK relationships are:

```text
auth.users.id
  ├── profiles.id
  ├── leads.advisor_id          (leads.id identifies the CRM customer)
  └── activities.advisor_id
          activities.lead_id ──→ leads.id
```

Profiles are not the intermediate FK parent for leads. A customer ID alone proves nothing. The ownership predicate is a verified session UUID matching `leads.advisor_id` for the requested `leads.id`.

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | `auth.uid()` non-null and equals `id` | No ordinary authenticated grant/policy | USING and WITH CHECK: same own-ID condition | No ordinary authenticated grant/policy |
| leads | non-null `auth.uid() = advisor_id` | WITH CHECK same owner condition | USING and WITH CHECK same owner condition | USING same owner condition |
| activities | non-null `auth.uid() = advisor_id` | WITH CHECK owner plus existing parent lead with `leads.id = lead_id` and `leads.advisor_id = auth.uid()` | USING own advisor; WITH CHECK owner plus owned parent lead | USING own advisor |

Policy names are `profiles_select_own`, `profiles_update_own`, `leads_{select,insert,update,delete}_own`, `activities_{select,insert,update,delete}_own` in the initial migration. Anon grants are revoked. `set_row_advisor` forces `NEW.advisor_id = auth.uid()` for lead/activity inserts and updates and rejects absent identity. A quota trigger separately governs lead creation; integration must not bypass it.

`app/leads/[id]/page.tsx` scopes both lead and history reads by verified `user.id`; `app/actions/leads.ts` scopes update/delete/stage changes the same way. This complements RLS. `requireAdvisor()` authenticates; it does not itself prove ownership of any supplied lead ID.

**[PROPOSED]** Preserve these layers for Planner. A service-role call bypasses ordinary RLS and must explicitly validate the authenticated actor and parent ownership first. Never forward CRM service-role credentials to Planner's browser. Prefer user-scoped database access where feasible.

## 6. Existing routes and boundaries

**[EXISTING]**

| Route | Responsibility / source |
|---|---|
| `/dashboard` | Authenticated summary/lead entry points, `app/dashboard/page.tsx` |
| `/leads` | Owned lead list/name-phone search, `app/leads/page.tsx`, `components/lead-search.tsx` |
| `/leads/new` | Add lead, `app/leads/new/page.tsx`, `components/lead-form.tsx` |
| `/leads/[id]` | Owned detail, history, stage controls and inline editing via `LeadEditor`; no separate edit route |
| `/follow-ups` | Upcoming schedule view from lead timestamps; not standalone follow-up entities |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Auth screens |
| `/auth/confirm` | GET/POST email/session confirmation handler |
| `/api/payments/cashfree/orders` | Authenticated PG order creation |
| `/api/payments/subscription-status` | Own payment/entitlement status |
| `/api/webhooks/cashfree/payments` | Trusted provider webhook boundary |
| `/payment/return` | Payment-return UI; redirect is not proof of paid access |
| `/admin/analytics` | Owner-only aggregate page in source; not an integration endpoint |

Server actions handle ordinary lead/auth writes; server pages directly read Supabase. Payment code demonstrates explicit route-handler and trusted RPC boundaries, but those endpoints/RPCs must not be reused for plans. There is no existing customer export API, planning-session API, plan-save API, arbitrary cross-origin CORS interface or CRM plan persistence.

**[PROPOSED]** The natural “Open in Planner” location is the authenticated `/leads/[id]` detail action area after ownership is established. A future versioned route-handler boundary fits a separate app better than exposing framework-generated server-action internals as a public contract.

## 7. Planner data mapping

All availability labels below refer to **[EXISTING]** CRM fields; interpretations/cross-app keys are **[PROPOSED]**.

| CRM field | Planner concept | Availability | Notes |
|---|---|---|---|
| `leads.id` | customerId / CRM lead reference | AVAILABLE | UUID; not a Planner customer UUID; never authorization by itself |
| verified `auth.users.id` | advisor context | AVAILABLE | Server-derived, not browser asserted |
| `name` | customerName | AVAILABLE | Person-identifying; send only for planning/proposal need |
| `phone` | contact/share destination | AVAILABLE | Optional disclosure, not normalized or an identity key |
| `date_of_birth` | dateOfBirth | AVAILABLE | Nullable ISO calendar date; do not timezone-convert DOB |
| DOB + as-of date | chronological age | DERIVABLE | Use DOB/as-of and agree engine age basis; do not send a competing editable age |
| `occupation` | occupation | AVAILABLE | Optional unstructured text |
| `monthly_income` | monthly income, INR | AVAILABLE | Income ≠ disposable budget; no automatic budget inference |
| monthly income × 12 | annualized income estimate | DERIVABLE | Only with explicit acknowledgement; not verified annual earnings |
| `family_size` | household size | AVAILABLE | Do not equate with financial dependants |
| none | dependants and dependant ages | NOT AVAILABLE | Planner must collect |
| none | monthlyBudget | NOT AVAILABLE | Planner must collect |
| none | goalType, goalAmount, yearsToGoal | NOT AVAILABLE | Lead stage/notes are not goals |
| policy text fields | existing-policy descriptions | AVAILABLE | Optional context only; no reliable sum-assured calculation |
| none structured | existingLifeCover | NOT AVAILABLE | Do not infer from free text without review |
| none structured | existingInvestments, liabilities | NOT AVAILABLE | Planner must collect |
| none | riskProfile | NOT AVAILABLE | Planner must collect |
| `address` | postal details | AVAILABLE | Exclude by default; not required to calculate planning needs |
| none | customer email | NOT AVAILABLE | Advisor email is not customer email |

Null means unknown/not supplied, never zero. Planner must confirm prefilled inputs, collect missing fields and preserve input provenance. A stale prefill is not permission to overwrite the CRM lead.

## 8. Minimal-data boundary

**[PROPOSED]** Default handoff: opaque CRM lead reference, display name, optional DOB, occupation and monthly income only when relevant and consented/authorized. Household size may be included with its exact meaning. Phone and existing-policy descriptions are opt-in only for an actual planning/share need.

Do not automatically transfer address, internal notes, activity history, follow-up schedule, lead-stage history, advisor email, billing state, webhook data or audit metadata. Never transfer passwords, access/refresh tokens, service-role keys or provider secrets. URLs must not contain CustomerPlan snapshots, customer names/phones/DOB/financial data or Supabase tokens. Logs/analytics/referrers must not capture payloads or handoff credentials. Planner's current local-draft storage needs a separate privacy, logout, shared-device and retention review before CRM data is introduced.

## 9. Domain/deployment and environment boundary

**[EXISTING]** `lib/site.ts` sets the production origin to `https://aptiwise.org`. `wrangler.jsonc` names Worker `aptiwise`, uses `vinext/server/fetch-handler`, `nodejs_compat`, compatibility date `2026-05-22`, and `dist/client` assets. `vite.config.ts` composes Vinext and Cloudflare plugins with RSC and SSR environments. Build is `npm run build`; deployment is `npm run deploy:cloudflare` using generated `dist/server/wrangler.json`. This audit does not deploy or certify the active domain-to-version assignment.

Supabase connection is configured via `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. `SUPABASE_SERVICE_ROLE_KEY` is used only by `lib/supabase/admin.ts`, which imports `server-only`. Its auth auto-refresh/persistence are disabled. The browser/public key is not equivalent to privileged access: RLS and the user's session govern user-scoped reads.

Other relevant existing configuration names: `NODE_ENV` (secure cookies/redirect origin), `OWNER_USER_ID` and `ANALYTICS_EXCLUDED_USER_IDS` (analytics-only, not Planner roles). Cashfree environment/version/credential variables exist but are outside this contract and must not cross the boundary. There is no existing Planner origin, audience, handoff key or integration credential configuration.

**[UNKNOWN]** Current Supabase project URL/value and dashboard settings are intentionally not read from secret files or copied here. One configured CRM Supabase project is used by the factories; whether Planner uses that project, another project or any Auth service is unverified. Planner's production origin and hosting platform are unknown. Same-site is not the same as same-origin; a separate subdomain must not be assumed to share these cookies.

## 10. Cross-app identity options (all PROPOSED)

| Option | Security | Complexity / fit | Risks and conditions |
|---|---|---|---|
| A. Shared Supabase project/session | Can retain the same Auth UUID and user-scoped RLS if both apps are trusted | Medium; fits Supabase clients, but requires explicit session acquisition/refresh design | Existing host cookies do not simply become available on a separate domain. Never copy tokens into URLs or broadly widen cookie Domain. Sharing a project expands trust; separate projects have unrelated UUIDs unless mapped |
| B. Signed short-lived handoff token | Must enforce issuer, audience, expiry, signature/key rotation, nonce and replay control; token only authorizes narrow planning scope | Medium; no such token infrastructure exists today | A signature does not encrypt PII or stop replay. Query-string bearer tokens leak. Prefer backchannel/POST exchange; do not put customer context in readable tokens |
| C. Server-created planning session with opaque, one-use handoff code | CRM binds session to verified advisor/lead, limits lifetime and validates ownership at exchange/save | Medium–high; fits future CRM route handlers; preferred independent-origin direction | Requires trusted Planner backend, audience/client authentication or PKCE-style binding, atomic one-use consumption, expiry and secure storage. A bare code alone must not be a broad CRM bearer credential |
| D. URL contains only lead ID/return reference | Navigation hints only, never proof of actor or ownership | Low only if independent authentication already exists | IDs can be enumerated/replaced; requires authenticated retrieval and RLS. Does not solve SSO or secure save-back |

**[PROPOSED recommendation]** Agree on option C for independently hosted apps: a CRM-created, short-lived, narrowly scoped planning session with server-to-server exchange. Bind exchange to the intended Planner client and session, and revalidate ownership on every sensitive boundary. A one-use opaque code is still sensitive; prefer form POST/backchannel transfer, avoid logs/history/referrers, and never use the code as the permanent plan ID. If a navigation query code is unavoidable, require an explicitly reviewed leakage/replay mitigation design rather than silently accepting it.

**[UNKNOWN / decision gate]** Planner backend capability, its own login model, shared-project suitability, allowed origins and authentication of save-back must be agreed before any transport is implemented. If Planner is static-only, do not give it service-role credentials; revisit independent authenticated user access or add a trusted backend. No current endpoint supports this recommendation.

## 11. Future CustomerPlan persistence and immutable history

**[PROPOSED]** Use a future table such as `planner_plans`, named to distinguish financial planning snapshots from billing subscriptions. Correct references are `advisor_id → auth.users.id` and `lead_id → public.leads.id`. UUID IDs with `gen_random_uuid()` and UTC `timestamptz` follow existing conventions. A separate planning-session table may be needed; neither exists today.

Suggested metadata: server-generated plan UUID, server-derived advisor/lead IDs, source application, contract/schema version, server receipt/creation timestamp, client snapshot timestamp (untrusted provenance), engine/version manifest, idempotency key, optional previous revision reference and content digest. Do not use editable timestamps as authorization or ordering proof. JSONB is a reasonable new snapshot representation, but these migrations do not establish an existing CustomerPlan/JSONB storage convention.

Frozen snapshot: validated JSON object containing the exact customer inputs, calculated results, selected configurations and explanatory/version context needed to reproduce the proposal as displayed. Store the snapshot, not merely inputs that would be recalculated with newer engines. Planner must supply its actual schema/version definition; this document does not invent engine output fields.

Prefer append-only revisions: editing/recalculating creates a new snapshot with a new ID. Separate mutable metadata (label, archived status, selected revision) from immutable snapshot/version/digest. An `updated_at` on metadata must not imply snapshot edits are allowed. Enforce immutability at the persistence boundary and database permission/trigger layer, not only in TypeScript. Browser-submitted calculations are not independently validated financial advice; specify which validations are structural versus calculation verification.

Ownership must include BOTH actor match and parent-lead ownership; two independent FKs do not enforce that they belong together. Future RLS: own SELECT; INSERT with `auth.uid() = advisor_id` and an owned parent lead; reject ownership reassignment; no ordinary snapshot UPDATE; deliberate delete/archive rules. Trusted backends require equivalent checks plus narrow authorization. Any future RPC must have explicit grants and reject cross-advisor bindings.

Current leads cascade-delete activity history. Do not blindly copy that rule to historical proposals: agree retention, customer deletion/privacy and whether to restrict parent deletion, cascade or keep a redacted historical reference. That choice can affect existing lead deletion behavior and needs separate approval. PDF byte-for-byte preservation may require storing a rendered artifact plus template/font versions; a frozen JSON snapshot alone does not guarantee future renderer-identical PDFs.

## 12. Return flow

**[PROPOSED]** CRM verifies advisor + owned lead → creates planning session → Planner exchanges handoff → collects missing inputs → freezes CustomerPlan → sends authenticated idempotent save request → CRM atomically validates/persists and returns receipt → navigation back to CRM `/leads/{leadId}` (optionally a server-validated plan reference).

Required references: CRM lead UUID, CRM-generated planning-session reference, persisted CRM plan UUID and snapshot schema version. Advisor identity comes from verified authentication/session binding, not caller assertions. CRM constructs the return path from the owned lead ID; do not accept arbitrary return origins/URLs. If expired/unauthenticated/deleted/reassigned, fail closed and show a safe recovery path. Navigating back is not evidence that persistence succeeded. Stage changes such as `QUOTATION_GIVEN` require a separately authorized workflow, not an automatic implication of saving a plan.

## 13. Draft versioned contract (NOT IMPLEMENTED)

**[PROPOSED]** The shapes below are conceptual JSON bodies exchanged after authentication, not URL query strings or existing endpoints. Version `1-draft` is not a published stable API.

### CRM → Planner: exchange response

```json
{
  "contractVersion": "1-draft",
  "planningSessionRef": "<opaque CRM session reference>",
  "expiresAt": "<server UTC ISO timestamp>",
  "advisorContext": { "crmAdvisorId": "<verified Auth UUID; informational>" },
  "customerRef": { "kind": "crm-lead", "id": "<leads.id UUID>" },
  "returnContext": { "destination": "crm-lead-detail" },
  "prefill": {
    "customerName": "<name>",
    "dateOfBirth": null,
    "occupation": null,
    "monthlyIncome": { "currency": "INR", "amount": null },
    "householdSize": null
  }
}
```

Send income amounts as agreed decimal strings when present, not floating-point-derived estimates. Nullable fields may be omitted by agreement; null is not zero. `householdSize` explicitly is not `dependants`. Phone/policy descriptions require an agreed optional extension. Do not send both conflicting age and DOB. `crmAdvisorId` is explanatory only: it is not accepted as authorization on the return request. `returnContext` is a destination enum, not a user-controlled URL.

### Planner → CRM: authenticated save request

```json
{
  "contractVersion": "1-draft",
  "planningSessionRef": "<issued reference>",
  "customerRef": { "kind": "crm-lead", "id": "<bound lead UUID>" },
  "idempotencyKey": "<unique snapshot-save key>",
  "customerPlanSchemaVersion": "<Planner-defined supported version>",
  "plannerSnapshotId": "<Planner-local snapshot reference>",
  "snapshotCreatedAt": "<Planner UTC ISO timestamp>",
  "engineManifest": { "version": "<agreed immutable engine release reference>" },
  "snapshot": { "<Planner schema-defined content>": "<frozen plan>" }
}
```

CRM must compare the requested lead with the server-bound session, revalidate ownership, reject expired/wrong-audience grants, validate schema/size/amount/date conventions and deduplicate saves atomically. Same idempotency key plus different content must conflict, not overwrite. Set server metadata independently. Do not send an unbounded blob or render untrusted snapshot HTML. Snapshot schema, request limits, cryptographic digest canonicalization and engine manifest structure are **[UNKNOWN]** pending Planner agreement.

### CRM → Planner: persistence receipt, then return navigation

```json
{
  "contractVersion": "1-draft",
  "crmPlanId": "<CRM-generated UUID>",
  "customerRef": { "kind": "crm-lead", "id": "<owned lead UUID>" },
  "customerPlanSchemaVersion": "<accepted version>",
  "savedAt": "<CRM server UTC timestamp>",
  "returnPath": "/leads/<owned lead UUID>"
}
```

The Planner-local snapshot ID and CRM persisted plan ID are different namespaces. CRM receipt is authoritative for successful storage. Future safe errors should distinguish invalid/expired authentication, unavailable or unauthorized resource (without ownership enumeration), invalid schema, idempotency conflict and transient failure. No existing API currently emits these receipts/errors.

## 14. Explicit security answers

1. **What prevents A reading B's customers today?** Verified Auth user identity, advisor-scoped server queries, RLS ownership policies and write owner-forcing triggers. Service-role code is a privileged exception, not ordinary advisor access.
2. **What identifier proves ownership?** No single identifier. The server must establish `verified user.id = leads.advisor_id` for `leads.id` under authorized access.
3. **Trust browser customer ID alone?** No. It is an untrusted selector; UUID unpredictability is not access control.
4. **Where revalidate?** At launch/prefill, handoff exchange, plan save, plan read/share/export and return-detail access; bind actor/session/lead together. Recheck at write time to avoid stale authorization.
5. **Can Planner use the existing session?** Only after agreeing trust, Supabase project/issuer and secure session transport/acquisition. It is not automatically available to a separate app.
6. **Separate domain?** Host cookie/local-storage boundaries apply; explicit authentication, exact origin allowlists and anti-CSRF controls are needed. CORS is not authentication. Never use wildcard credentialed sharing.
7. **Never in URLs?** Passwords, access/refresh tokens, service-role/provider credentials, CustomerPlan JSON, sensitive customer/financial inputs. Treat handoff codes as credentials too and design leakage protections.
8. **Future persistence RLS?** Own advisor and owned lead checks on insertion/reading, immutable snapshot revisions, no owner reassignment, deliberate retention/delete controls; narrow service/RPC grants. No RLS change is made now.

## 15. Decisions required before implementation

**[UNKNOWN]** Planner origin/backend/Auth model and Supabase tenancy; CustomerPlan schema/size/version policy; engine age rules; sharing authorization/expiry; customer consent/minimization; PDF storage; retention/deletion; whether planning is free or paid (do not inherit payment assumptions); plan revision/idempotency semantics; allowed return flow and expired-session UX.

**[PROPOSED]** Both agents should agree on these before an additive migration or route handler is designed. Do not alter existing Auth confirmation handlers, billing endpoints, lead quota or RLS as a shortcut. First integration tests must include cross-advisor denial, forged IDs, expired/replayed handoffs, conflicting retries, immutable historical snapshots, lead deletion races and safe separate-origin behavior.

## 16. Audit validation and delivery scope

**[EXISTING]** This task creates only `docs/planner-integration-contract.md`. Existing modified analytics files and untracked scripts/Loader.io assets are excluded from its commit. No migration, API, app change, dependency install, production query, build, load test or deployment is part of this documentation task. Validate the staged diff contains this document alone before committing/pushing the current branch.

# Specenter — Administration (P13)

P13 replaces prototype administration authority with a server-authoritative
administrative backend over the existing canonical persistence. It introduces
no second source of truth: accounts, projects, subscriptions, payments, usage
and AI execution stay in their owning tables, and administration reads and
mutates them through their existing service boundaries.

## 1. Administrator identity and authorization

- Identity is the P03 application account (`accounts.id`), resolved from the
  validated Better Auth session cookie.
- `src/server/admin/authorization.ts` (`requireAdminActor`) is the single
  server-only authorization boundary. Every administrative server function
  calls it before any query or mutation. It:
  1. authenticates the session;
  2. resolves the canonical application account idempotently;
  3. rejects a soft-deleted account;
  4. re-reads the current persisted `accounts.is_admin` flag;
  5. rejects an account with an effective restriction.
- Browser-supplied `adminAccountId` values remain in the legacy `AdminService`
  request types for consumer compatibility, but the canonical client never
  forwards them, and every server transport schema is strict about the fields
  it accepts. A forged query string, role label, email or cached session
  snapshot grants nothing.
- Privilege changes take effect on the next request because the flag is read
  from PostgreSQL per request. The UI boundary uses an account-scoped query key
  so a cached "allowed" result for one account is never reused for another.
- The `/admin` route boundary (`AdminAccessBoundary`) is a UX guard only.
  Server functions are independently authorized.

## 2. Provisioning

Administrator provisioning is operator-only and lives outside the public
browser API:

```bash
pnpm admin list
pnpm admin grant --email operator@example.com --reason "Initial operator access"
pnpm admin revoke --email operator@example.com --reason "Access no longer required"
pnpm admin bootstrap
```

- The command loads environment with the same precedence as the database
  scripts (process env > `.env.local` > `.env`).
- It resolves an existing application account by its Better Auth email, changes
  only `accounts.is_admin`, and writes durable operator-attributed audit
  evidence in the same transaction.
- It is idempotent (`already-administrator` / `not-administrator`).
- Revocation refuses to remove the final *usable* administrator (flagged, not
  deleted, not restricted).
- It creates no default administrator, password or hardcoded account, and
  grants nothing to the first user, an email domain, a plan or a browser value.

### 2.1 Environment bootstrap (`ADMIN_EMAILS`)

`ADMIN_EMAILS` (server-only, comma-separated) is the deployment-level bootstrap
policy for the owner account. Source: `src/server/admin/bootstrap.ts`.

| Property              | Behavior                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| Matching              | Exact full address only, case-insensitive after trim. A display name, a domain or a partial match never grants. |
| Verification          | The persisted `user.email_verified` must be true **and** equal the session address.                |
| Authority             | Grant-only. It promotes through `grantAdministrator` (same advisory lock, same audit evidence).    |
| Timing                | Applied at the administrative authorization boundary, so a listed owner gains access on the next request. |
| Idempotent            | Yes. A second run reports `already-administrator` and writes no second audit row.                 |
| Malformed value       | Fails closed: nothing is granted, the count of rejected entries is logged, and production readiness reports an error. |
| Empty / unset         | Bootstrap disabled. No administrator is created.                                                  |
| Removal semantics     | Deleting an address from the configuration does **not** revoke access. Revocation stays an explicit audited `pnpm admin revoke`. |

`pnpm admin bootstrap` applies the same policy from an operator shell (useful
before the owner's first request, e.g. during a release). It reports each
configured address as `granted`, `already-administrator` or `not-found` (no
registered verified account).

Because removal never revokes, a configuration typo cannot lock a deployment
out of its own admin area; and because promotion requires an existing verified
account, the environment cannot invent an identity.

- `UD08` (organizational administrator policy) remains unresolved: the
  technical mechanism is implemented and documented, but who should be an
  administrator beyond the configured owner is not an approved product decision.

## 3. Permission scope

There is one administrator capability set, matching the existing product. It is
not an enterprise RBAC system and no super-admin role exists. Individual
actions apply their own domain preconditions and narrow checks:

| Capability               | Access                                                   |
| ------------------------ | -------------------------------------------------------- |
| Administrative reads     | Administrator                                            |
| Account restrictions     | Administrator; never self; never the final usable admin  |
| Subscription monitoring  | Administrator (read-only)                                |
| Subscription mutations   | Unavailable pending commercial policy                    |
| Payment reconciliation   | Administrator through the P12 provider-status boundary   |
| Activation retry         | Administrator through the P12 activation transaction     |
| AI operation monitoring  | Administrator                                            |
| Safe dispatch redrive    | Administrator, eligible queued operations only           |
| Usage review             | Administrator (records a review, never edits usage)      |
| Catalog visibility       | Administrator (read-only)                                |
| Catalog editing          | Unavailable until commercial policy approval             |
| Provisioning             | Trusted operator CLI only                                |

No administrative endpoint accepts table names, column names, SQL, arbitrary
JSON patches, arbitrary operation types or arbitrary target statuses.

## 4. Route and service inventory

Existing administrative routes are preserved:

`/admin`, `/admin/users`, `/admin/users/$userId`, `/admin/subscriptions`,
`/admin/subscriptions/$subscriptionId`, `/admin/transactions`,
`/admin/transactions/$transactionId`, `/admin/ai-operations`,
`/admin/ai-operations/$operationId`, `/admin/plans`, `/admin/system-health`,
`/admin/audit-logs`.

`AdminService` methods and their P13 status:

| Method                                               | P13 status                                        |
| ---------------------------------------------------- | ------------------------------------------------- |
| `getOverview`                                        | Canonical aggregate queries                       |
| `listUsers`, `getUser`                                | Canonical account queries                         |
| `getAccountRestriction`                              | Canonical restriction read                        |
| `suspendAccount`, `banAccount`, `restoreAccount`      | Supported narrow mutations                        |
| `listSubscriptions`, `getSubscription`                | Canonical P12 monitoring                          |
| `grantSubscription`, `extendSubscription`             | Unavailable: commercial policy unapproved         |
| `changeSubscriptionPlan`                             | Unavailable: UD09 / proration unapproved          |
| `revokeSubscription`                                 | Unavailable: refund/revocation policy unapproved  |
| `correctMonthlyUsage`                                | Unavailable: correction policy unapproved         |
| `listTransactions`, `getTransaction`                  | Canonical payment monitoring                      |
| `verifyPaymentStatus`                                | Supported via P12 status reconciliation           |
| `retryActivation`                                    | Supported for verified paid, pending activation   |
| `listPlans`                                          | Canonical read-only catalog                       |
| `savePlan`, `archivePlan`                            | Unavailable: pricing is environment-configured    |
| `listPackages`                                       | Empty: no package catalog exists                  |
| `savePackage`, `archivePackage`                      | Unavailable: top-ups are unapproved               |
| `listOperations`, `getOperation`                      | Canonical execution monitoring                    |
| `retryOperation`                                     | Narrow dispatch reconciliation only               |
| `reviewOperationUsage`                               | Supported review recorded in audit                |
| `getSystemHealth`                                    | Evidence-based health                            |
| `listAuditEntries`                                   | Canonical durable audit history                   |

The production default for every hook and page is the canonical
`adminService` from `src/services/admin-client.ts`. The prototype
`createMockAdminService` remains only for isolated tests and fixtures.

## 5. Dashboard metric definitions

| Metric                   | Definition                                                                  |
| ------------------------ | --------------------------------------------------------------------------- |
| Total users              | Non-deleted application accounts, all time                                  |
| Active paid subscribers  | Subscriptions with paid time still effective at server time                 |
| Revenue                  | Sum of verified paid payment-order amounts with `paid_at` in the period    |
| New users                | Accounts registered within the selected period                              |
| Revenue series           | Monthly buckets of the same verified paid amounts                           |
| Pending payments         | Payment orders in `created`/`pending`                                        |
| Failed generations       | Failed AI operations completed in the period                                |
| CLI sync failures        | Unavailable: real CLI integration is deferred (M22)                         |
| Subscriptions ending     | Paid subscriptions ending within the next 7 days                             |

Revenue excludes pending, failed, expired, refunded, partially refunded and
disputed orders. It is per currency; mixed currencies produce an unavailable
value instead of an invented exchange rate. A manually granted subscription (when
supported in future) is not revenue. No DAU/MAU, growth percentage or MRR/ARR is
fabricated.

## 6. Account restrictions

Persistence: `account_restrictions` (migration `0013`).

- Fields: target account, kind (`suspended` / `banned`), status (`active`,
  `restored`, `expired`, `superseded`), reason, start/end, creating
  administrator, close metadata, revision.
- A partial unique index allows at most one `active` row per account.
- Effectiveness is resolved from server time: an expired suspension is not
  active even before it is materialized. No background expiration job is
  required for enforcement.
- Suspensions require a bounded duration (1–365 days); bans are indefinite and
  are not account deletion.
- Restoration preserves the original action row and records who restored it
  and why. It never changes the subscription or payment history.
- Repeated equivalent requests are idempotent; a different active restriction is
  a conflict.
- Privileged changes serialize on one advisory lock; target rows are locked, and
  self-restriction and final-usable-administrator removal are rejected.
- Every applied mutation commits together with its `admin_audit_events` row.

## 7. Restriction enforcement

`src/server/restrictions.ts` is the central resolver. It is consulted at:

- `requireAuthenticatedAccount` (protected application routes and server
  operations: projects, workspace mutations, billing actions, AI transport);
- `evaluateAiOperationAccess` (interactive AI, durable registration, queued
  execution and canonical acceptance policy);
- queued worker execution, before claim and before any provider call;
- administrator authorization (a restricted administrator is denied);
- the signed-in user's restriction screen (account-scoped read).

Preserved access: sign-out, the restriction explanation screen, support/contact,
verified Midtrans notification processing and billing reconciliation (these run
without an authenticated session and are not blocked by account restriction).

Behavior by operation state:

- **Queued**: not executed; finalized as `failed` with the safe `restricted`
  code. Attempt counters are untouched and no provider call is made.
- **Running**: not force-killed by P13. The existing P11 cancellation and
  ownership contracts govern it; the provider request is not claimed to have
  stopped. Future operations are blocked.
- **Successful, unaccepted**: the stored result remains; canonical acceptance
  requires an authenticated operation and is blocked while restricted.
- **Already accepted**: the canonical artifact is preserved untouched.

Provider usage evidence and execution records are never deleted or zeroed by a
restriction.

## 8. Payment administration

- Monitoring reads `payment_orders` and safe `payment_events` fields only.
  Snap tokens, server keys, signatures, raw payloads and payment instruments
  are never projected.
- "Verify payment status" reuses `syncPaymentOrderFromProvider`: it is
  rate-limited per order, skips terminal orders, validates provider identity and
  amount through the P12 state machine, and keeps canonical state during a
  provider outage. The administrator cannot submit a payment status.
- "Retry activation" is available only for a verified `paid` order whose
  activation is `pending`. `requires-review` is refused with its reason;
  applied activations are returned idempotently. It never creates another
  charge, payable transaction, allowance or extension.
- Refund, reversal and dispute evidence is read-only. No refund execution or
  entitlement revocation is implemented.

## 9. AI operations and recovery

- Operation lists and details come from `execution_operations`, attempts,
  `usage_records` and the P11 recovery metadata. Prompts, results, executable
  input and fenced worker identities are not projected.
- Detail includes execution mode, attempt count, dispatch/recovery counters,
  interruption reason, lease/heartbeat presence, cancellation state, bounded
  error codes, provider usage quality and canonical acceptance state derived
  from accepted version rows.
- Redrive eligibility: only a `queued` operation with zero provider attempts,
  an eligible account/project and remaining dispatch budget. Terminal
  operations are never reset, attempt counters are never reset, and ambiguous
  provider execution is refused. The action reuses the idempotent dispatch path
  (the operation row is the dispatch intent) and records an audit event.
- Usage review writes audit evidence only. It never modifies provider usage.
- Recovery monitoring reuses the P11 read model; no second recovery coordinator
  or browser-driven recovery exists.

## 10. System health evidence

| Service               | Evidence                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| Application API       | This authenticated request was served                                                          |
| Database              | A bounded local query (`select 1`)                                                              |
| Background workers    | `worker_health` heartbeats (fresh ≤ 90 s). Stale evidence is `unknown`, never proof of a worker |
| AI provider           | Configuration presence only (`unknown` when configured; no probe)                              |
| Payment integration   | Configuration presence only (`unknown` when configured; no probe)                              |
| CLI synchronization   | `not-implemented` (M22 deferred)                                                                |

The worker writes one health row per instance at start, every 30 seconds, and on
draining/stopped transitions. No real AI generation or payment creation is used
as a health check, and no external probe runs on dashboard render. Incident
history has no canonical persistence and is presented as an honest empty state.

## 11. Catalog and packages

- Plan identity, display prices, project limits and entitlements come from the
  shared `PLAN_CATALOG`. Payable IDR amounts come from the P12 environment-backed
  pricing catalog with its configuration version.
- The administrative catalog is read-only. Environment prices cannot be
  overridden from the admin UI, and required plans cannot be archived.
- No package/top-up catalog exists. `listPackages` returns an empty list and all
  package mutations are unavailable (`UD01` and related commercial decisions
  remain unresolved).

## 12. Audit

`admin_audit_events` (migration `0013`) is the durable append-only record:

- Actor account (or null for operator/system), actor type, action, target type
  and identity, reason, safe bounded before/after summaries, outcome,
  idempotency key, correlation id and server timestamp.
- Successful supported mutations write their audit row in the same database
  transaction. If audit persistence fails, the mutation rolls back.
- External provider actions (payment reconciliation) do not hold a transaction
  across the network call; the outcome is persisted afterwards and ambiguous
  outcomes are recorded honestly.
- No credentials, tokens, provider payloads, prompts or private project content
  are stored. No editing, deletion or automatic pruning is exposed.
- The audit UI supports action, administrator, date range, search, outcome in
  detail and deterministic offset pagination; the full history is never loaded
  into the browser.

## 13. Search, pagination and bounds

- Search text is trimmed to 80 characters and LIKE wildcards are escaped.
- Page sizes are bounded to 100; page numbers are positive and reconciled.
- Sorts are allowlisted and always include a stable tie-breaker.
- Operations and audit use the existing opaque offset cursor model; user,
  subscription and transaction lists use the existing numbered-page contract.
- No all-platform dataset is loaded into the browser and no separate search
  engine is introduced.

## 14. Security boundaries

- Ordinary accounts cannot invoke administrative functions, enumerate other
  accounts, read foreign payment records, change their own administrator flag,
  restore their own restriction or read the audit log.
- Administrators cannot execute SQL or commands, read OAuth/session tokens or
  the Midtrans server key, forge payment settlement, bypass execution fencing,
  rewrite provider usage or modify immutable purchase snapshots.
- Server-only modules keep `@tanstack/react-start/server-only`; `vite.config.ts`
  import protection covers `src/server` and `src/db`.
- Administrative data stays in memory in TanStack Query; nothing sensitive is
  persisted to browser storage.

## 15. Remaining limitations

- IDR checkout prices and commercial allowances are unapproved; paid checkout
  and commercial enforcement remain unconfigured.
- Subscription grant/extend/plan-change/revoke and usage correction stay
  unavailable until their policies are approved.
- External Midtrans notification delivery and interactive sandbox settlement
  remain in the manual verification backlog.
- Real CLI integration is deferred (M22).
- Manual browser verification is deferred until after P14 by explicit user
  decision.

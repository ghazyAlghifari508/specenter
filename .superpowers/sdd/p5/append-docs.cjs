const fs = require('node:fs')
const path = require('node:path')

const root = process.cwd()
const sections = {
  'docs/backend/progress.md': `
## P13 Summary

- Administrator authorization is server-authoritative (\`requireAdminActor\`): session → canonical account → persisted \`is_admin\` → effective restriction, re-read per request.
- Provisioning: operator-only \`pnpm admin grant|revoke|list\` with audit evidence, idempotency and final-usable-administrator protection. UD08 organizational policy remains unresolved.
- Account restrictions persist in \`account_restrictions\` with server-time expiry, preserved history and atomic audit; they are enforced by \`requireAuthenticatedAccount\`, the AI access policy and the worker pre-claim check while payment notifications stay unblocked.
- Canonical read models replace fixture data for overview, users, subscriptions, transactions, AI operations, health, catalog and audit. The production default is \`adminService\` from \`src/services/admin-client.ts\`.
- Supported actions: suspend/ban/restore, payment status reconciliation, activation retry, safe queued-operation dispatch reconciliation and usage review. Subscription administration, usage correction and catalog/package edits remain unavailable pending commercial policy.
- M17/M18 production authority retired; \`specenter.mock-admin.v1\` preserved untouched.
- Migration \`0013_strong_killraven\`: \`account_restrictions\`, \`admin_audit_events\`, \`worker_health\`.
- Details: [administration.md](administration.md), [phases/P13.md](phases/P13.md).
`,
  'docs/backend/roadmap.md': `
P13 implementation and automated verification are complete on \`fullstack\`.
Administrator authorization and provisioning, canonical administrative read
models, persistent account restrictions, durable audit history and mock
administration retirement are implemented. Commercial configuration and manual
verification remain deferred. See [administration.md](administration.md) and
[phases/P13.md](phases/P13.md).
`,
  'docs/backend/architecture.md': `
## P13 Administrative Architecture

- **Authorization:** \`src/server/admin/authorization.ts\` is the only administrative authorization boundary. It derives the administrator from the session and PostgreSQL on every request; browser identity fields in the legacy \`AdminService\` contracts are not forwarded.
- **Transport:** \`src/services/admin-functions.ts\` exposes narrow \`createServerFn\` endpoints with strict input schemas. Expected failures return \`AdminTransportResult\` unions from \`src/schemas/admin.ts\`; \`src/services/admin-client.ts\` implements \`AdminService\` over them. No generic endpoint accepts table names, SQL, arbitrary patches or arbitrary operation types.
- **Read models:** \`src/server/admin/*\` projects canonical tables (\`accounts\`, Better Auth identity, \`projects\`, \`subscriptions\`, \`payment_orders\`, \`execution_operations\`, \`usage_records\`, \`usage_periods\`, \`admin_audit_events\`, \`account_restrictions\`, \`worker_health\`). No production \`AdminDataset\` is constructed.
- **Mutations:** restrictions and audit commit in one transaction; provider reconciliation runs outside a transaction and persists its outcome afterwards; AI redrive reuses the P11 idempotent dispatch path.
- **Server-only boundary:** every admin store imports \`@tanstack/react-start/server-only\`; the client imports only schemas, functions and the client service.
- **Presentation:** the existing admin shell, pages, tables, dialogs and filters are preserved; only data sources and unavailable-action states changed.

Full reference: [administration.md](administration.md).
`,
  'docs/backend/database.md': `
## P13 Administrative Tables

Migration \`drizzle/0013_strong_killraven.sql\` (applied; rerun is a no-op):

- \`account_restrictions\`: one active restriction per account (partial unique index), kind/status checks, expiry coherence, ownership FKs (\`restrict\`), revision.
- \`admin_audit_events\`: append-only administrative evidence with actor FK, action/target identity, safe JSONB state summaries, outcome, idempotency and correlation identity; unique \`(action_type, idempotency_key)\` where present; target/actor/date indexes.
- \`worker_health\`: one row per worker instance with readiness state and bounded heartbeat timestamps.

No existing table is altered, and no account, subscription, payment, usage or execution record is duplicated. Details: [administration.md](administration.md).
`,
  'docs/backend/billing.md': `
## Administrative monitoring and reconciliation (P13)

- Subscription monitoring reads canonical \`subscriptions\` through the effective-state resolver; an ended period displays as expired/Free even when the stored status is stale. Commercial usage is shown as \`unconfigured\` rather than as an invented percentage.
- Payment monitoring reads \`payment_orders\`/\`payment_events\` safe fields. "Verify payment status" reuses \`syncPaymentOrderFromProvider\` (rate-limited, terminal-aware, provider-authoritative); administrators cannot submit a status. "Retry activation" reuses the P12 activation transaction and refuses \`requires-review\` transitions.
- Grant, extend, plan-change, revoke and usage correction remain unavailable: UD01/UD03/UD09, proration, refund and correction policy are unapproved. Manually granted subscriptions, pending Snap orders and verified-but-unactivated payments are never counted as revenue.
- A manual grant can never create a paid transaction, and a retry can never create another charge, allowance or extension.
`,
  'docs/backend/execution-recovery.md': `
## Administrative monitoring and redrive (P13)

- The admin operation list/detail reuse the P11 execution records: status, attempts, provider usage quality, dispatch/recovery counters, interruption reason, lease/heartbeat presence, cancellation and canonical acceptance provenance. No prompts, results or fencing tokens are projected.
- Redrive is dispatch reconciliation only: a queued operation with zero provider attempts and an eligible account/project may re-enter the idempotent enqueue path. Terminal operations are never reset, attempt counters are never reset, and ambiguous provider execution is refused. It never creates a new generation or calls the provider.
- Booking a usage review writes administrative audit evidence; it does not modify usage.
- Worker readiness for administration comes from bounded \`worker_health\` heartbeats written by the standalone worker. Stale evidence is reported as unknown, never as a live worker. The recovery coordinator remains a single P11 implementation.
`,
  'docs/backend/workflows.md': `
## Administrative Workflows (P13)

### Administrative restriction mutation

\`\`\`text
Admin session -> requireAdminActor (DB flag + restriction)
 -> advisory privileged lock -> lock target account
 -> reject self / final usable admin
 -> materialize expired active row if any
 -> insert or restore account_restrictions (+ revision)
 -> insert admin_audit_events (same transaction) -> commit
\`\`\`

### Administrative dispatch reconciliation

\`\`\`text
Admin session -> requireAdminActor -> load operation
 -> reject terminal / running / attempted / restricted
 -> idempotent enqueue of the existing operation row (P11 dispatch intent)
 -> record audit outcome (no provider call, no counter reset)
\`\`\`

### Administrative payment verification

\`\`\`text
Admin session -> requireAdminActor -> load canonical order
 -> P12 provider status sync (rate-limited; no transaction across the call)
 -> P12 payment state machine / activation
 -> persist reconciliation audit outcome
\`\`\`
`,
  'docs/backend/data-model.md': `
## P13 Administrative Entities (IMPLEMENTED)

Migration \`0013_strong_killraven\`.

### Entity: \`account_restrictions\`

Purpose: persists administrative suspension/ban decisions and their lifecycle.
Key fields: \`id\`, \`account_id\` (FK accounts), \`kind\` (\`suspended\`/\`banned\`), \`status\` (\`active\`/\`restored\`/\`expired\`/\`superseded\`), \`reason\`, \`starts_at\`, \`ends_at\`, \`created_by_account_id\`, \`created_at\`, \`closed_at\`, \`closed_by_account_id\`, \`close_reason\`, \`revision\`.
Constraints: one active row per account (partial unique), kind/status checks, reason length, ban has no end / suspension has a future end, closed-state coherence, revision ≥ 0.

### Entity: \`admin_audit_events\`

Purpose: durable append-only administrative evidence.
Key fields: \`id\`, \`actor_account_id\`, \`actor_type\`, \`action_type\`, \`target_type\`, \`target_id\`, \`reason\`, \`previous_state\`, \`resulting_state\`, \`outcome\`, \`idempotency_key\`, \`correlation_id\`, \`created_at\`.
Constraints: actor type/outcome checks, administrator actor coherence, unique action+idempotency key when present, actor/action/target/date indexes.

### Entity: \`worker_health\`

Purpose: persisted worker readiness evidence for administrative health.
Key fields: \`worker_id\` (PK), \`state\`, \`started_at\`, \`last_heartbeat_at\`, \`last_recovery_at\`, \`last_recovery_outcome\`, \`stopped_at\`, \`updated_at\`.

These tables reference canonical entities and never duplicate accounts, subscriptions, payments, usage or execution records.
`,
  'worker/README.md': `
## Worker health evidence (P13)

The standalone worker writes one \`worker_health\` row per instance:

- on start (state \`starting\`), after queue/recovery initialization (\`ready\`),
  and on shutdown (\`draining\`, then \`stopped\`);
- on a bounded 30-second heartbeat that refreshes \`last_heartbeat_at\`.

The administrative health page treats heartbeats older than 90 seconds as
unknown liveness, never as an active worker. Multiple worker instances are
independent rows. Writes are best effort: a database failure is logged and does
not crash the worker. Rows are retained as operational history; no automatic
deletion policy is introduced.
`,
}

for (const [relative, content] of Object.entries(sections)) {
  const file = path.join(root, relative)
  const existing = fs.readFileSync(file, 'utf8')
  const separator = existing.endsWith('\n') ? '' : '\n'
  fs.appendFileSync(file, `${separator}${content}`, 'utf8')
  console.log(`appended ${relative}`)
}

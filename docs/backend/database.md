# Specenter — Database Development Workflow

## Overview

Specenter uses PostgreSQL as its relational store and Drizzle ORM for type-safe queries, schema definition, and migration management. This document describes the implemented database foundation established during P02.

## Architecture

```
┌──────────────────────────────────────────────────┐
│                  Application Code                │
├──────────────────────────────────────────────────┤
│  getDatabase() / createDatabaseBoundary(pool)    │
│         (src/db/index.ts)                        │
├──────────────────────────────────────────────────┤
│  Drizzle ORM (drizzle-orm/node-postgres)         │
├──────────────────────────────────────────────────┤
│  pg Pool (src/db/pool.ts)                        │
├──────────────────────────────────────────────────┤
│  PostgreSQL                                       │
└──────────────────────────────────────────────────┘
```

All database access is **server-only**. Client bundles cannot import `pg`, `drizzle-orm`, or any `src/db/` module. This is enforced by Vite's `importProtection` in `vite.config.ts`.

## Required Environment Configuration

### Local development

The following variable must be set in `.env.local`:

```
DATABASE_URL=postgresql://user:password@host:port/database
```

The existing `.env.local` already contains a configured `DATABASE_URL`. Do not modify it unless you need a different database.

### Precedence

Environment precedence is consistent across every database entry point: **explicit process env > `.env.local` > `.env`**. A key is considered supplied by presence, not truthiness, so an explicitly set empty value is preserved. `.env.local` overrides `.env` for the same key; `.env` is only the lower-priority default. The shared loader is `scripts/lib/load-env.mjs`, used by `scripts/db.mjs` and `scripts/verify-db.mjs`.

### Environment loading

Different tools load `.env.local` differently:

| Execution context            | How `.env.local` is loaded                                  |
| ---------------------------- | ----------------------------------------------------------- |
| TanStack Start dev server    | Vite's `loadEnv('development', ...)` loads it               |
| `node scripts/db.mjs`        | Shared loader: `.env.local` over `.env`                     |
| `node scripts/verify-db.mjs` | Shared loader: `.env.local` over `.env`                     |
| `node --env-file .env.local` | Node 24 built-in flag                                       |
| Drizzle Kit CLI              | Loads `.env` only (not `.env.local`) — use `scripts/db.mjs` |

The `scripts/db.mjs` helper loads both `.env` and `.env.local`, with `.env.local` taking precedence. All database commands use this helper.

### Production

In production, set `DATABASE_URL` as a server environment variable directly. Never include it in application code or configuration files.

## Database Access Pattern

### Getting a database instance

```typescript
import { getDatabase } from '@/db'

const db = getDatabase()
const result = await db.execute(sql`SELECT 1`)
```

### Testing with a specific pool

```typescript
import { createDatabaseBoundary } from '@/db'
import { Pool } from 'pg'

const pool = new Pool({ connectionString: '...' })
const db = createDatabaseBoundary(pool)
```

## Pool Lifecycle

### Pool ownership

The application-wide pool is a module-level singleton in `src/db/pool.ts`. It is lazily initialised on the first call to `getPool()` or `getDatabase()`.

During TanStack Start's Vite dev server hot-module replacement, module-level state is lost on each re-evaluation. To prevent duplicate pool creation, the pool instance is also cached on `globalThis.__specenter_db_pool__`. This cache survives HMR cycles while the Vite dev server process lives.

```typescript
import { getPool } from '@/db/pool'

// First call creates the pool, subsequent calls return the same instance
const pool = getPool()
```

### Pool configuration

| Setting                   | Value | Rationale                                                           |
| ------------------------- | ----- | ------------------------------------------------------------------- |
| `max`                     | 10    | Sufficient for the single-server modular monolith (P02–P05)         |
| `connectionTimeoutMillis` | 10s   | Long enough for transient network issues, short enough to fail fast |
| `idleTimeoutMillis`       | 30s   | Frees connections during low activity without rapid churn           |

### Pool error handling

The pool's `error` event logs unexpected client errors using Pino. The pool automatically replaces failed clients on subsequent requests.

### Pool shutdown

Call `closeDatabase()` or `closePool()` during server shutdown:

```typescript
import { closeDatabase } from '@/db'

await closeDatabase()
```

Shutdown is idempotent: the pool reference is captured before it is cleared, and the `globalThis` cache is cleared only when it still points at the closed pool, so the pool is ended exactly once (no double `.end()`), and a later `getPool()` creates a fresh pool rather than reusing a closed one.

## Drizzle Initialization

The Drizzle ORM instance is created in `src/db/index.ts` using `drizzle-orm/node-postgres`. It includes the schema registry from `src/db/schema/`.

```typescript
// src/db/index.ts
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import * as schema from '@/db/schema'
import { getPool } from '@/db/pool'

export type SpecenterDatabase = NodePgDatabase<typeof schema>

export function createDatabaseBoundary(pool: Pool): SpecenterDatabase {
  return drizzle({ client: pool, schema })
}
```

## Schema Organization

```
src/db/
  index.ts          — Drizzle instance, type, boundary
  config.ts         — DATABASE_URL validation
  pool.ts           — pg Pool singleton, lifecycle, error handling
  schema/
    index.ts        — Schema registry (P03 auth/account + P04/P05 projects + P06 AI execution + P08/P09/P10 workspace documents)
    auth.ts         — Better Auth tables (user, session, account, verification)
    account.ts      — Application account + onboarding preferences
    projects.ts     — Canonical project entity (P04) + P05 Discovery/Tech Stack + P07 planning artifact columns
    ai.ts           — P06 AI execution operations, per-provider attempts, factual usage measurements
    workspace.ts    — P08 canonical Spec/AC documents and immutable version history
    design.ts       — P09 canonical Design Direction, artifact (content + layout) and immutable versions
    build.ts        — P10 canonical Build plan/progress/layout artifact and immutable versions
```

## Application Migrations (P03–P06)

- `drizzle/0000_flimsy_salo.sql` (P03): creates `user`, `session`, `account`, `verification`, `accounts`, `onboarding_preferences` with FKs/indexes.
- `drizzle/0001_slippery_landau.sql` (P03 fix): adds the `user.provider_username` column declared in the Better Auth user schema.
- `drizzle/0002_happy_kylun.sql` (P04): creates `projects` (13 columns), check constraints for lifecycle/planning stage/revision/non-blank name/archive coherence, `owner_id → accounts.id` FK (`ON DELETE restrict`), and `ix_projects_owner_deleted_at`.
- `drizzle/0003_light_cerise.sql` (P05): adds `projects.confirmed_discovery`, `tech_stack_draft`, `feature_generation_handoff` (nullable JSONB), `discovery_write_revision` and `tech_stack_write_revision` (integer NOT NULL default 0), and non-negative check constraints. Existing project rows and their `discovery_draft` values are preserved untouched.
- `drizzle/0004_last_santa_claus.sql` (P06): creates `execution_operations`, `execution_operation_attempts`, and `usage_records` with account/project/attempt FKs (`ON DELETE restrict`), status/mode/token/duration coherence checks, unique `(operation_id, attempt_number)`, unique usage per attempt, and query indexes. No future artifact/billing tables are added.
- `drizzle/0005_ai_worker_inputs.sql` (P06 follow-up): adds nullable `execution_operations.executable_input jsonb` for validated worker execution revisions.
- Journal/snapshots live in `drizzle/meta/`; bookkeeping is Drizzle's `__drizzle_migrations` table. pg-boss manages its own `pgboss` schema separately and is not recreated in Drizzle migrations.
- `drizzle/0006_p07_planning_artifacts.sql` adds nullable `projects.feature_canvas_state`, `projects.wireframe_state`, and `projects.initial_prd_handoff` JSONB columns. The existing project owner foreign key governs all three. History only: the `wireframe_state` column added here was dropped by `0017_remove_wireframe_artifacts.sql`.
- `drizzle/0007_wet_puma.sql` (P08) creates `prd_documents`, `prd_versions`, `ac_documents`, and `ac_versions` with project ownership FKs (`ON DELETE restrict`), unique current-document-per-project indexes, unique version sequences, partial unique generation-acceptance identities, and non-negative revision checks.
- `drizzle/0008_big_psynapse.sql` (P08 follow-up) adds derived preview columns (`prd_documents.main_preview`, `ac_documents.acceptance_preview`) and `ac_documents.source_requirement_digests`.
- `drizzle/0009_shocking_martin_li.sql` (P09) creates `design_directions`, `design_artifacts` and `design_versions` with project ownership FKs (`ON DELETE restrict`), unique project identity, unique version sequence, partial unique generation-acceptance identity, and non-negative content/layout/write revision checks.
- `drizzle/0010_familiar_meggan.sql` (P10) creates `task_artifacts` and `task_versions` with project ownership FKs (`ON DELETE restrict`), unique project identity, unique version sequence, partial unique generation-acceptance and proposal-checkpoint identities, and non-negative plan/progress/layout revision checks.
- `drizzle/0011_material_night_nurse.sql` (P11) adds execution ownership, fencing generation, lease/heartbeat timestamps, bounded dispatch/recovery metadata, interruption reason and their check constraints to `execution_operations`, plus partial indexes for queued dispatch and nonterminal recovery scans. It is additive: every existing operation remains readable, and legacy rows simply have no lease metadata.
- `drizzle/0014_sturdy_karnak.sql` adds `projects.assistant_state jsonb` and `projects.assistant_write_revision integer NOT NULL DEFAULT 0` with a non-negative check.
- `drizzle/0015_happy_swarm.sql` (R03) adds nullable `execution_operations.progress jsonb` (bounded namespaced provisional snapshots `{ prd?, ac?, design?, build? }`), `execution_operations.progress_updated_at timestamptz` and `execution_operations.error_detail text` (safe drifted-field diagnostic). It is additive and non-destructive.
- `drizzle/0016_typical_black_cat.sql` (R03) adds nullable `projects.wireframe_decision jsonb`, the explicit Wireframe include/skip decision bound to the current Feature Canvas hierarchy revision. It was additive and non-destructive; history only: the column was dropped by `0017_remove_wireframe_artifacts.sql`.
- `drizzle/0017_remove_wireframe_artifacts.sql` (S02) retires the Wireframe artifact: it moves any non-terminal `execution_operations` row of the removed `wireframe.generate-structure` type to a safe terminal `failed`/`unavailable` state, then drops `projects.wireframe_state` and `projects.wireframe_decision`. Historical operation rows are preserved as immutable accounting evidence; every other artifact, billing record and ownership relationship is untouched.
- Applied with `pnpm db:migrate`; re-running `pnpm db:migrate` applies nothing; `pnpm db:check` reports consistency. Existing P03–P10 account/onboarding/project/AI/workspace data is preserved (additive tables/columns).

Each implementation phase adds its entity schemas in the owning domain directory:

| Phase | Schema Module                | Entity Tables                                                                                                      |
| ----- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| P03   | `src/db/schema/auth.ts`      | Better Auth-managed (via adapter)                                                                                  |
| P03   | `src/db/schema/account.ts`   | `accounts`, `onboarding_preferences`                                                                               |
| P04   | `src/db/schema/projects.ts`  | `projects` (initial `discovery_draft` JSONB; no separate `project_drafts` table)                                   |
| P05   | `src/db/schema/projects.ts`  | Discovery/Tech Stack artifact columns + write revisions on `projects` (no new tables)                              |
| P06   | `src/db/schema/ai.ts`        | `execution_operations`, `execution_operation_attempts`, `usage_records` (migration 0004 + 0005 executable_input)   |
| P07   | `src/db/schema/projects.ts`  | Feature Canvas, Initial PRD Handoff on `projects` (migration 0006)                                                 |
| P08   | `src/db/schema/workspace.ts` | `prd_documents`, `prd_versions`, `ac_documents`, `ac_versions` (migrations 0007–0008)                              |
| P09   | `src/db/schema/design.ts`    | `design_directions`, `design_artifacts`, `design_versions` (migration 0009)                                        |
| P10   | `src/db/schema/build.ts`     | `task_artifacts`, `task_versions` (migration 0010)                                                                 |
| P11   | `src/db/schema/ai.ts`        | Execution ownership/lease/dispatch/recovery columns and partial indexes on `execution_operations` (migration 0011) |
| R03   | `src/db/schema/ai.ts`        | `execution_operations.progress`, `progress_updated_at`, `error_detail` (migration 0015)                            |
| P12   | `src/db/schema/...`          | Billing and subscription                                                                                           |
| P13   | `src/db/schema/...`          | Admin support tables                                                                                               |

## Available Database Commands

| Command            | Purpose                                   | Modifies DB | Requirements         |
| ------------------ | ----------------------------------------- | ----------- | -------------------- |
| `pnpm db:generate` | Generate migration from schema changes    | No          | Schema changes exist |
| `pnpm db:migrate`  | Apply pending migrations to database      | Yes         | Generated migrations |
| `pnpm db:check`    | Verify schema and migration consistency   | No          | —                    |
| `pnpm db:verify`   | Introspect database and compare to schema | No          | Live database        |
| `pnpm db:studio`   | Launch Drizzle Studio web UI              | No          | Live database        |

All commands load environment from `.env` and `.env.local` automatically via `scripts/db.mjs`.

## Migration Workflow

1. **Define or update schema** in the owning phase's schema module.
2. **Generate migration:** `pnpm db:generate` — creates a new SQL file in `drizzle/`.
3. **Review generated SQL** in the migration file.
4. **Apply migration:** `pnpm db:migrate` — applies pending migrations to the database.
5. **Verify:** `pnpm db:check` — confirms schema and migration consistency.
6. **Commit** migration files alongside schema changes.

### Important rules

- Do not use `pnpm db:generate` to push schema push as a replacement for version-controlled migrations.
- Do not run migrations on every application startup.
- Do not create destructive reset commands.
- Migration journals are maintained by Drizzle Kit's `__drizzle_migrations` table automatically. No custom migration tracking table is needed.

## Database Verification

Run `node scripts/verify-db.mjs` to verify:

- PostgreSQL driver connectivity
- Drizzle ORM query execution
- Pool reuse behavior
- Transaction commit and rollback
- Pool cleanup
- Application database boundary: a Vitest integration test (`tests/unit/database-integration.test.ts`) exercises the real `getDatabase()` / `getPool()` / `closeDatabase()` modules against the configured database.

Expected output: 10 checks (`Results: 10 passed, 0 failed`), including the application boundary integration.

## Integration Testing

Database integration tests skip automatically when no local database credentials are present. Project persistence integration tests (P04) live in `tests/unit/project-persistence-integration.test.ts`; P05 planning persistence/authorization/concurrency/atomicity tests live in `tests/unit/planning-artifacts-integration.test.ts`; the service → server → PostgreSQL → deferred overlay compatibility flow lives in `tests/unit/project-workspace-compatibility-integration.test.tsx`. P06 AI persistence/worker integration coverage lives in `tests/unit/ai-operations-integration.test.ts`, `ai-discovery-regressions.test.ts`, `ai-tech-stack-operations.test.ts`, and `ai-worker-integration.test.ts` (real PostgreSQL + pg-boss, deterministic provider doubles). All create and clean only isolated test-owned Better Auth users/accounts/projects and AI operation rows.

To run database verification:

```bash
node scripts/verify-db.mjs
```

This requires `DATABASE_URL` to be configured in `.env.local`.

Unit tests for database configuration (`tests/unit/database-config.test.ts`) do NOT require a live database and are part of the standard suite.

## Security Constraints

- PostgreSQL credentials are server-only. Never expose them in client code.
- `DATABASE_URL` is never imported by client modules (enforced by `importProtection`).
- Database pool initialization cannot execute in the browser.
- Error messages do not reveal the connection string.
- No public database access endpoint exists.
- No debug endpoint exposes database details.

## Troubleshooting

| Symptom                             | Likely cause                               | Fix                                    |
| ----------------------------------- | ------------------------------------------ | -------------------------------------- |
| `Missing DATABASE_URL`              | `.env.local` not loaded or missing         | Check `.env.local` exists and is set   |
| `ECONNREFUSED`                      | PostgreSQL not running                     | `pg_isready` or start PostgreSQL       |
| `password authentication failed`    | Wrong credentials in `DATABASE_URL`        | Verify credentials against PostgreSQL  |
| Pool creation on every request      | HMR reload, `globalThis` guard not working | Check `getPool()` uses global cache    |
| Drizzle Kit can't find schema       | Wrong schema path in `drizzle.config.ts`   | Verify `schema` path exists            |
| Migration generates empty output    | No schema changes detected                 | Normal when schema is unchanged        |
| Tests fail with DB connection error | Test running without DATABASE_URL          | Only `database-config.test.ts` is unit |

## P12 Billing Tables

Migration `0012_sudden_chat` adds five tables (full field reference in
[data-model.md](data-model.md#p12-billing-entities-implemented)):

| Table            | Purpose                                                           |
| ---------------- | ----------------------------------------------------------------- |
| `subscriptions`  | One effective subscription per application account (Free default) |
| `payment_orders` | Immutable purchase snapshot + Midtrans order identity/state       |
| `payment_events` | Verified provider evidence and deterministic deduplication        |
| `usage_periods`  | Commercial usage period, allowance, reserved/consumed totals      |
| `usage_ledger`   | One reservation/settlement row per logical AI operation           |

Operational notes:

- All billing rows are owned by `accounts.id`; deletion is restricted while
  account-retention policy (UD04) is unresolved.
- Amounts are integer minor units with a currency code; no floating point.
- Uniqueness is the correctness boundary: `(account_id, idempotency_key)` and
  `provider_order_id` for payments, `event_key` for events,
  `(account_id, period_start)` for periods, `operation_id` for the ledger.
- The application never writes pg-boss-managed schema; billing reconciliation
  uses the application tables only.
- Existing data is preserved: the migration only creates new tables, indexes
  and constraints.

## Source Files

| File                                                              | Responsibility                                                                                         |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/db/config.ts`                                                | DATABASE_URL validation and loading                                                                    |
| `src/db/pool.ts`                                                  | pg Pool singleton, lifecycle, error handling                                                           |
| `src/db/index.ts`                                                 | Drizzle ORM instance, types, boundary                                                                  |
| `src/db/schema/index.ts`                                          | Schema registry (entry point for Drizzle Kit)                                                          |
| `scripts/db.mjs`                                                  | Database CLI helper (env loading)                                                                      |
| `scripts/lib/load-env.mjs`                                        | Shared env loader (explicit > .env.local > .env)                                                       |
| `scripts/verify-db.mjs`                                           | Database connectivity verification script                                                              |
| `tests/unit/database-config.test.ts`                              | Unit tests for database configuration                                                                  |
| `tests/unit/database-env-precedence.test.ts`                      | Env precedence unit tests                                                                              |
| `tests/unit/database-pool-lifecycle.test.ts`                      | Pool shutdown idempotency tests                                                                        |
| `tests/unit/database-integration.test.ts`                         | Application boundary integration against PostgreSQL                                                    |
| `tests/unit/project-persistence-integration.test.ts`              | P04 project ownership/lifecycle/concurrency integration (PostgreSQL + Better Auth)                     |
| `tests/unit/planning-artifacts-integration.test.ts`               | P05 Discovery/Tech Stack persistence, authorization, concurrency, atomicity (PostgreSQL + Better Auth) |
| `tests/unit/project-workspace-compatibility-integration.test.tsx` | P05 service → server → PostgreSQL → deferred overlay compatibility flow                                |
| `tests/unit/project-service-adapter.test.tsx`                     | P05 server adapter, write-revision preconditions, overlay compatibility, cache guard                   |
| `drizzle.config.ts`                                               | Drizzle Kit configuration                                                                              |

## P13 Administrative Tables

Migration `drizzle/0013_strong_killraven.sql` (applied; rerun is a no-op):

- `account_restrictions`: one active restriction per account (partial unique index), kind/status checks, expiry coherence, ownership FKs (`restrict`), revision.
- `admin_audit_events`: append-only administrative evidence with actor FK, action/target identity, safe JSONB state summaries, outcome, idempotency and correlation identity; unique `(action_type, idempotency_key)` where present; target/actor/date indexes.
- `worker_health`: one row per worker instance with readiness state and bounded heartbeat timestamps.

No existing table is altered, and no account, subscription, payment, usage or execution record is duplicated. Details: [administration.md](administration.md).

## P14 Production Operations

- **Controlled migration entry:** `scripts/migrate.mjs` applies the committed chain with drizzle-orm's migrator (no drizzle-kit needed at runtime) and is idempotent. Web and worker instances never migrate on startup. Local development may still use `pnpm db:migrate`.
- **Backup and restore:** `pnpm db:backup`, `pnpm db:restore` and `pnpm db:drill` ([backup-restore.md](backup-restore.md)). The executed drill preserved 27 tables, 40 foreign keys, 87 indexes, 14 migrations and representative data into a separate disposable database.
- **Connection budget (documented, not a capacity guarantee):**
  - web: application pool max 10 + send-only pg-boss producer pool max 2 = 12;
  - worker: application pool max 10 + pg-boss pool max 4 (concurrency 2) = 14;
  - migrate/admin/backup/verification: short-lived process-local connections.
  - A default PostgreSQL `max_connections=100` comfortably fits one web + one worker; additional worker instances add 14 each. This is an estimate for the approved single-host topology, not a load-tested limit.
- **Readiness:** `/api/ready` performs a bounded `SELECT 1` through the shared pool and always releases its client exactly once.

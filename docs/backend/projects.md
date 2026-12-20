# Specenter — Project Persistence (P04)

Implemented in P04. PostgreSQL is the authoritative store for project identity,
ownership, metadata, lifecycle, and the initial Discovery draft. Deferred
workspace artifacts remain in an explicitly transitional browser-local overlay
until their owning phases migrate them.

## Schema

Source: `src/db/schema/projects.ts` (registered in `src/db/schema/index.ts`).
Migration: `drizzle/0002_happy_kylun.sql` (bookkeeping in Drizzle
`__drizzle_migrations`).

Table: `projects`

| Column            | Type          | Nullable | Default    | Notes                                                              |
| ----------------- | ------------- | -------- | ---------- | ------------------------------------------------------------------ |
| `id`              | `text`        | NOT NULL | —          | Primary key; canonical route-safe project id                       |
| `owner_id`        | `uuid`        | NOT NULL | —          | FK → `accounts.id` (`ON DELETE restrict`)                          |
| `name`            | `text`        | NOT NULL | —          | Trimmed non-blank project name                                     |
| `description`     | `text`        | NOT NULL | `''`       | Project description / idea text                                    |
| `lifecycle`       | `text`        | NOT NULL | `'active'` | `active` \| `archived`                                             |
| `planning_stage`  | `text`        | NOT NULL | `'idea'`   | `idea` \| `discovery` \| `tech-stack` \| `features` \| `workspace` |
| `is_draft`        | `boolean`     | NOT NULL | `false`    | Draft presentation flag                                            |
| `discovery_draft` | `jsonb`       | NULL     | NULL       | Validated `DiscoveryDraftSchema` (initial + last canonical)        |
| `revision`        | `integer`     | NOT NULL | `0`        | Optimistic-concurrency revision for canonical metadata             |
| `created_at`      | `timestamptz` | NOT NULL | `now()`    | Server-managed                                                     |
| `updated_at`      | `timestamptz` | NOT NULL | `now()`    | Server-managed; bumped by canonical metadata writes                |
| `archived_at`     | `timestamptz` | NULL     | NULL       | Present iff `lifecycle = 'archived'`                               |
| `deleted_at`      | `timestamptz` | NULL     | NULL       | Provisional reversible deletion marker (UD04 pending)              |

Constraints:

- `projects_lifecycle_valid` — `lifecycle IN ('active', 'archived')`
- `projects_planning_stage_valid` — allowed planning stages
- `projects_revision_valid` — `revision >= 0`
- `projects_name_not_blank` — `char_length(btrim(name)) > 0`
- `projects_archive_metadata_valid` — active has `archived_at IS NULL`; archived has `archived_at IS NOT NULL`
- `projects_owner_id_accounts_id_fk` — `owner_id → accounts.id` (`ON DELETE restrict`)

Indexes: primary key on `id`; `ix_projects_owner_deleted_at` on `(owner_id, deleted_at)` for owner-scoped listing.

`discovery_draft` is runtime-validated with `DiscoveryDraftSchema` on input and
on output (`src/server/projects/records.ts`); the Drizzle `$type` annotation is
not treated as validation.

## Ownership and authorization

- Runtime helper: `requireAuthenticatedAccount(request?)` in `src/server/auth/request-account.ts`.
  It reads the current request (or a test-supplied request), validates the
  Better Auth session cookie via `getSessionFromRequest`, resolves the
  application account through `ensureApplicationAccount`, and rejects
  soft-deleted accounts. The canonical owner is `accounts.id` (UUID), never the
  Better Auth `user.id`.
- Browser-supplied `ownerId` is retained only on the compatibility
  `ProjectService` request types and query keys. Server transport payloads do
  not include it; strict Zod input schemas reject unexpected fields. Every
  database read/mutation predicate includes `owner_id = authenticated account`.
- Missing, foreign-owner, and soft-deleted projects return the same
  `not-found` failure; client `getProject` maps `not-found`/`invalid` to `null`.
  Administrative status does not bypass project ownership.

## Creation contract

`CreateDraftProjectRequest` in `src/services/projects.ts` keeps its existing
shape (`ownerId`, optional `projectId`, `name`, `description`, `discoveryDraft`,
optional `delayMs`). The server transport input is
`CreateDraftProjectInputSchema` (`src/schemas/project.ts`) without `ownerId`.

A canonical draft is created in one insert with:

- `ownerId` = authenticated `accounts.id`
- `name` = trimmed validated name
- `description` = request description
- `lifecycle = 'active'`, `planningStage = 'discovery'`, `isDraft = true`
- `discoveryDraft` = validated initial Discovery draft
- `revision = 0`, server-managed `createdAt` / `updatedAt`, `archivedAt = null`, `deletedAt = null`

Project identifiers are route-safe text (`ProjectIdSchema`: 1–100 chars of
`[A-Za-z0-9_-]`, starting alphanumerically). New clients generate
`proj_<crypto.randomUUID()>` via `createProjectIdentifier()` and reuse it across
retries of the same idea; the server also generates this format when
`projectId` is omitted. A caller-supplied id is idempotent only when the same
owner retries an identical creation payload; an existing id owned by another
account, a deleted id, or a different payload returns `conflict` without
overwriting or resurrecting anything.

The initial Discovery draft (and its preview) is the only Discovery data P04
owns. Subsequent Discovery editing, confirmation, Tech Stack persistence, and
their real transitions belong to P05. Legacy fixture identifiers are never
reinterpreted.

## Lifecycle, revision, and deletion

- Metadata mutation coalescing: every canonical mutation increments `revision`
  atomically in the SQL `UPDATE`, sets `updatedAt` from the server, and
  includes the ownership + lifecycle predicates in the `WHERE` clause.
- Rename requires `expectedRevision` and an `active` project; archived projects
  reject rename. Stale revisions return `stale`.
- Archive is `active → archived` with `archivedAt = now`; repeated archive
  returns `invalid-transition`. Restore is `archived → active` with
  `archivedAt = null`; restoring an active project returns `invalid-transition`.
  Archive/restore do not reset planning stage, identity, or deferred artifacts.
- Delete is provisionally reversible (UD04 remains unresolved): it sets
  `deleted_at` and increments revision, excludes the project from listings and
  reads, rejects all ordinary mutations, and keeps the row/identity (no purge,
  retention job, trash UI, or user recovery workflow). A duplicate create with
  a deleted project id returns `conflict`. Future artifact tables must scope
  reads/mutations through the parent project's `deleted_at` and must only be
  physically purged after an approved account-deletion/retention policy exists.
- `revision` is the project metadata revision only. Future artifact revisions
  (Discovery, Features, PRD, AC, Design, Build) remain separate.

## Server boundary and transport

- Server-only orchestration: `src/server/project-lifecycle.ts`
  (`listProjects`, `getProject`, `createDraftProject`, `renameProject`,
  `archiveProject`, `restoreProject`, `deleteProject`,
  `transitionProjectWorkspace`).
- Persistence: `src/server/projects/store.ts` (owner-scoped queries and atomic
  conditional updates) and `src/server/projects/records.ts` (row → validated
  `CanonicalProjectRecord`).
- Client transport: `src/services/project-functions.ts` uses
  `createServerFn` and dynamically imports the server-only implementation inside
  each handler, matching `src/services/auth-functions.ts`.
- Result contract: explicit unions with `ProjectFailureReason` (`session`,
  `invalid`, `not-found`, `archived`, `planning-locked`, `invalid-transition`,
  `stale`, `conflict`, `unavailable`). Raw PostgreSQL errors stay server-side;
  the client receives safe messages only.
- Server responses use `CanonicalProjectRecordSchema` (no deferred workspace
  artifacts). Client transport payloads contain no owner id, lifecycle,
  timestamps, revision assignments, billing fields, or artifact completion flags.

## Service adapter and query cache

- `src/services/project-client.ts` exports `serverProjectService`, the runtime
  implementation of `ProjectService` selected by default in project hooks and
  workspace components. It delegates P04 operations to the server functions and
  deferred workspace operations to the transitional path below.
- Query keys stay `projectQueryKeys.library(ownerId)` and
  `projectQueryKeys.detail(ownerId, projectId)` in
  `src/features/projects/hooks/use-projects.ts`; `ownerId` is the session
  account id used for client scoping only. Mutations update/reconcile canonical
  records and invalidate the library; sign-out clears the query cache.
- `getProject` returns `null` for invalid/missing/foreign/deleted ids and throws
  for session/unavailable failures; `listProjects` surfaces unavailable as an
  error state (never an empty successful list or fixture fallback).

## Transitional workspace compatibility

Deferred artifacts remain browser-local under the clearly named key
`specenter.project-artifacts.v1` (`src/services/project-artifacts.ts`), keyed
by the server-derived canonical owner id and project id. The overlay Zod schema
contains only artifact/derived-preview fields; it cannot carry or override
canonical metadata. It attaches only after an authorized canonical project is
loaded from the server, never creates project identities, and cannot resurrect a
deleted project or turn an archived project active.

Shared pure mutations live in
`src/features/projects/domain/workspace-mutations.ts` and are used by both the
isolated mock service and the transitional adapter.

Each deferred workspace operation:

1. Loads the canonical project from the server (`getProjectFn`).
2. Applies the existing pure artifact/workflow transformation (archived,
   planning-lock, project-membership, and stale-token checks preserved).
3. Persists the canonical metadata update (name/description/planningStage/
   isDraft/updatedAt/revision) through one narrow typed authenticated server
   transition (`transitionProjectWorkspaceFn`).
4. Only after the server accepts, writes the deferred artifacts to the local
   overlay and returns the canonical record merged with overlay artifacts.

Narrow transition types (`ProjectWorkspaceTransitionSchema`):
`discovery-draft`, `discovery-completed`, `tech-stack-draft`,
`tech-stack-completed`, `feature-canvas-saved`, `planning-step-saved`,
`spec-handoff-committed`, `prd-workspace-saved`, `workspace-saved` (optional
`expectedUpdatedAt` for task-workspace staleness). Each validates lifecycle and
planning-lock predicates atomically; there is no generic patch operation.

Limitations (honest transitional semantics):

- Discovery draft edits, confirmed Discovery, Tech Stack, Feature Canvas,
  Wireframe, PRD, AC, Design, Build, and Assistant state are browser-local and
  do not synchronize across devices/accounts. P05–P10 replace them with real
  persistence.
- Planning transitions validate the typed state change and lifecycle invariants
  server-side, not the browser-local artifact evidence that triggered them.
  Those are temporary prototype semantics owned by P05–P10.
- Sanitized workspace artifact fields cannot override canonical ownership,
  lifecycle, name, planning stage, revision, timestamps, or deletion state.
- Existing legacy prototype libraries (`specenter.mock-projects.v1` /
  `specenter.mock-projects.v2`) are not read, imported, seeded, migrated, or
  deleted by the runtime service (UD06 unresolved). `src/services/mock/projects.ts`
  and `src/services/mock/project-fixtures.ts` remain isolated for tests/prototype
  fixtures only; new real accounts start empty.
- Plan/project limits are not enforced server-side in P04 because no approved
  server-authoritative subscription/entitlement source exists yet; client mock
  subscription state is never trusted. Authoritative enforcement belongs to P12
  (UD03/entitlements).

## Verification

```bash
pnpm exec vitest run tests/unit/project-validation.test.ts
pnpm exec vitest run tests/unit/project-service-adapter.test.tsx
pnpm exec vitest run tests/unit/project-persistence-integration.test.ts
pnpm exec vitest run tests/unit/project-workspace-compatibility-integration.test.tsx
node scripts/verify-db.mjs
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
pnpm db:check
```

The integration tests create isolated test-owned Better Auth users/accounts and
clean only those rows. They require `DATABASE_URL` and `BETTER_AUTH_SECRET` in
the local environment.

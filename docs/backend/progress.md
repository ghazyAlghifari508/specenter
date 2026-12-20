# Specenter — Full-Stack Migration Progress

## Current State

| Field                  | Value                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| Current branch         | `fullstack`                                                                              |
| Baseline commit        | `5617043`                                                                                |
| P04 starting HEAD      | `1a64116`                                                                                |
| Latest completed phase | P04 (implementation; see limitations)                                                    |
| Current phase          | P04 (completion)                                                                         |
| Next phase             | P05 — Discovery & Tech Stack Persistence                                                 |
| Outstanding blockers   | None technical                                                                           |
| Pending decisions      | See `decisions.md` (UD01–UD09; UD04 deletion retention and UD08 provisioning unresolved) |

## Phase History

| Phase | Status                       | Branch      | SHA           |
| ----- | ---------------------------- | ----------- | ------------- |
| P00   | ✅ Complete                  | `fullstack` | `bc149fe`     |
| P01   | ✅ Complete                  | `fullstack` | `5617043`     |
| P02   | ✅ Complete                  | `fullstack` | (see commits) |
| P03   | ✅ Complete (implementation) | `fullstack` | (see commits) |
| P04   | ✅ Complete (implementation) | `fullstack` | (see commits) |

## Branch Summary

| Branch      | Purpose                    | Last Updated |
| ----------- | -------------------------- | ------------ |
| `main`      | Stable integrated baseline | P00          |
| `prototype` | Frontend prototyping       | P00          |
| `fullstack` | Full-stack migration work  | Active       |

## P03 Summary and User-Confirmed Verification

Implemented the real authentication and application-account foundation:

- Better Auth 1.7.x with Google and GitHub OAuth, mounted at `/api/auth/*`.
- PostgreSQL/Drizzle persistence: Better Auth tables (`user`, `session`, `account`, `verification`) plus application tables (`accounts`, `onboarding_preferences`), migration `drizzle/0000_flimsy_salo.sql` and `0001_slippery_landau.sql`.
- Server-authoritative session retrieval for protected routes; the client session store is a projection of the server snapshot.
- Account profile read/update with revision checks; onboarding preferences persisted atomically.
- Admin authorization from `accounts.is_admin` (server-side only).

**P03 manual OAuth verification — USER-REPORTED CONFIRMED:** The user explicitly confirmed that the requested manual P03 verification steps succeeded, including Google OAuth, GitHub OAuth, session continuity, onboarding, profile persistence, and sign-out. This is recorded as user-reported manual verification, **not** an automated test executed by this agent. OAuth setup was not repeated in P04.

## P04 Summary

Implemented canonical authenticated PostgreSQL project management while preserving deferred workspace capabilities through an explicit transitional boundary:

- Canonical `projects` table (`src/db/schema/projects.ts`) and migration `drizzle/0002_happy_kylun.sql` (applied; journal/snapshot committed).
- Ownership via `accounts.id` UUID (`projects.owner_id` non-null FK, `ON DELETE restrict`); server resolves the authenticated account through `requireAuthenticatedAccount()` (`src/server/auth/request-account.ts`). Browser-supplied owner ids are not authoritative.
- Real server operations: list, get, draft creation (atomic with validated initial Discovery draft), rename, archive, restore, and provisional reversible delete, plus narrowly typed transitional workspace metadata transitions (`src/server/project-lifecycle.ts`, `src/server/projects/store.ts`, `src/server/projects/records.ts`).
- Client-callable TanStack Start transport (`src/services/project-functions.ts`) returning explicit result unions and validated canonical project payloads; no owner/lifecycle/revision/timestamp fields accepted as mass assignment.
- Runtime service adapter `serverProjectService` (`src/services/project-client.ts`) replaces mock project CRUD as the default in hooks and workspace components. Legacy mock fixtures remain isolated for tests; new real accounts start with an empty library.
- Deferred workspace artifacts use the transitional browser-local overlay `specenter.project-artifacts.v1` (`src/services/project-artifacts.ts`) scoped by server-derived canonical owner/project id and paired with narrow authenticated metadata transitions via shared pure domain mutations (`src/features/projects/domain/workspace-mutations.ts`).
- Project metadata concurrency uses integer `revision` with atomic SQL predicates (`expectedRevision` for rename/archive/restore/delete); artifact revisions remain separate.
- Deletion is provisionally reversible soft delete (`deleted_at`) because UD04 remains unresolved; no purge/trash UI. Minimal delete-dialog copy correction reflects removal from the library rather than irreversible physical deletion.

## Completed Migration Responsibilities

- P03: M01 Auth, M02 Session, M04 Account, M20 Onboarding (see `migration-matrix.md`). Corresponding mock modules were removed.
- P04: M03 Projects is **partially migrated at operation level** — `listProjects`, `getProject`, `createDraftProject`, `renameProject`, `archiveProject`, `restoreProject`, `deleteProject` use PostgreSQL. Remaining workspace methods (Discovery/Tech Stack, Feature Canvas/Wireframe, PRD/AC, Design, Build, Assistant) remain transitional browser-local artifacts owned by P05–P10; see `migration-matrix.md`.

## Verification Results (P04 final)

- Typecheck (`pnpm typecheck`): PASS
- Lint (`pnpm lint`): PASS (0 errors; existing repository warnings only)
- Format (`pnpm format:check`): FAIL only for pre-existing/user-owned `docs/prompts/p1.md` (user-modified instruction file, not touched) and `drizzle/meta/0001_snapshot.json` (committed in P03 before P04); all P04 files formatted
- Unit tests (`pnpm test`): 1123 pass, 1 fail — `tests/unit/billing-ui.test.tsx` F19 usage-dialog copy assertion (pre-existing, unrelated to P03/P04)
- P04 focused tests (all pass against real PostgreSQL when configured):
  - `tests/unit/project-validation.test.ts`: 7 tests
  - `tests/unit/project-service-adapter.test.tsx`: 7 tests
  - `tests/unit/project-persistence-integration.test.ts`: 9 tests (real Better Auth sessions + real database; isolated test-owned users/accounts/projects cleaned up)
  - `tests/unit/project-workspace-compatibility-integration.test.tsx`: 1 service → server → PostgreSQL → overlay flow
- Database boundary integration (`tests/unit/database-integration.test.ts` via `node scripts/verify-db.mjs`): PASS (8 tests)
- Database verification (`node scripts/verify-db.mjs`): PASS (`Results: 10 passed, 0 failed`)
- Migration generation/review/apply/rerun/consistency: PASS (`drizzle/0002_happy_kylun.sql`; `pnpm db:migrate` rerun applies nothing; `pnpm db:check` PASS; 3 migrations recorded)
- Existing auth/account data preservation: PASS (before/after counts unchanged: 1 user, 1 account; P04 integration tests cleaned all test rows — verified final counts 1 user, 1 account, 0 projects, 0 sessions)
- Production build (`pnpm build`): PASS
- Server-only boundary: PASS (build succeeds with Vite `importProtection`; client assets contain no `src/server/**`, `pg`, Drizzle server DB boundary, or server project persistence)
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded by phase instructions)
- Manual UI checklist: PENDING MANUAL VERIFICATION (below)

## Remaining Limitations

- Account deletion is unavailable until project/billing ownership exists (D29).
- Admin role provisioning is unresolved (UD08); no user-facing way to grant admin.
- UD04 project deletion retention remains unresolved; P04 deletion is provisional reversible soft delete without purge/trash/recovery UI.
- UD06 legacy prototype project migration remains unresolved; `specenter.mock-projects.v1`/`v2` data is deliberately untouched and not auto-imported; old mock fixtures are not seeded for real accounts.
- UD03/plan entitlements unresolved; server-side project-limit enforcement is deferred to P12 (no client mock subscription trust).
- Deferred workspace artifacts (Discovery edits/confirmed context, Tech Stack, Feature Canvas, Wireframe, PRD, AC, Design, Build, Assistant state) are browser-local and do not sync across devices; P05–P10 own their real persistence. Narrow workspace metadata transitions do not validate browser-local artifact evidence server-side yet.
- Playwright E2E specs still seed the legacy mock-session localStorage key; they need Better Auth authentication before they can run again. Not run in P04 (excluded by instruction).

## Manual Verification Requirements (P04 checklist)

P03 manual OAuth verification is already user-confirmed and does not need repeating.

1. Run `pnpm dev` and sign in with an onboarded account.
2. Create a project from the composer; confirm it opens discovery.
3. Refresh and confirm the project remains in the library with its persisted metadata.
4. Rename the project, refresh, and confirm the new name persists.
5. Archive the project, confirm it appears under Archived, restore it, and confirm it returns to All projects with planning state intact.
6. Using a disposable test project, verify delete removes it from the library and its URL no longer opens it. Do not delete an important project.
7. Sign out, sign in with another authenticated account, and confirm project isolation (not listed, not openable by URL).
8. Confirm the new project can open and use its existing planning flow (discovery save, refresh, continuing toward tech stack).

## Unresolved User Decisions

- UD03 (plan entitlements): UNRESOLVED; P04 defers server project-limit enforcement.
- UD04 (project deletion retention): UNRESOLVED; provisional reversible soft delete implemented.
- UD06 (legacy prototype data migration): UNRESOLVED; legacy data untouched.
- UD08 (admin role provisioning): UNRESOLVED; secure boundary implemented, no approved grant mechanism.
- UD01, UD02, UD05, UD07, UD09 unchanged.

## Key Artifacts

| Document              | Path                               |
| --------------------- | ---------------------------------- |
| Repository Audit      | `docs/backend/repository-audit.md` |
| Migration Matrix      | `docs/backend/migration-matrix.md` |
| Architecture Baseline | `docs/backend/architecture.md`     |
| Data Model            | `docs/backend/data-model.md`       |
| Workflows             | `docs/backend/workflows.md`        |
| Decisions             | `docs/backend/decisions.md`        |
| Roadmap               | `docs/backend/roadmap.md`          |
| Database              | `docs/backend/database.md`         |
| Authentication        | `docs/backend/authentication.md`   |
| Projects (P04)        | `docs/backend/projects.md`         |
| Progress              | `docs/backend/progress.md`         |
| P00 Handoff           | `docs/backend/phases/P00.md`       |
| P01 Handoff           | `docs/backend/phases/P01.md`       |
| P02 Handoff           | `docs/backend/phases/P02.md`       |
| P03 Handoff           | `docs/backend/phases/P03.md`       |
| P04 Handoff           | `docs/backend/phases/P04.md`       |

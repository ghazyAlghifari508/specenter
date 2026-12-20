# Specenter — Full-Stack Migration Progress

## Current State

| Field                  | Value                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Current branch         | `fullstack`                                                                                                                   |
| Baseline commit        | `5617043`                                                                                                                     |
| P04 starting HEAD      | `1a64116`                                                                                                                     |
| P04 final commit       | `2bdc825` (user subsequently pushed; P05 started from `a1bc96a`)                                                              |
| P05 starting HEAD      | `a1bc96a`                                                                                                                     |
| Latest completed phase | P05 (implementation; see limitations)                                                                                         |
| Current phase          | P05 (completion)                                                                                                              |
| Next phase             | P06 — AI Gateway, Usage & Worker Foundation                                                                                   |
| Outstanding blockers   | None technical                                                                                                                |
| Pending decisions      | See `decisions.md` (UD01–UD09; UD04 deletion retention, UD02 usage unit, UD06 legacy migration, UD08 provisioning unresolved) |

## Phase History

| Phase | Status                       | Branch      | SHA                             |
| ----- | ---------------------------- | ----------- | ------------------------------- |
| P00   | ✅ Complete                  | `fullstack` | `bc149fe`                       |
| P01   | ✅ Complete                  | `fullstack` | `5617043`                       |
| P02   | ✅ Complete                  | `fullstack` | (see commits)                   |
| P03   | ✅ Complete (implementation) | `fullstack` | (see commits)                   |
| P04   | ✅ Complete (implementation) | `fullstack` | `2bdc825` + user push `a1bc96a` |
| P05   | ✅ Complete (implementation) | `fullstack` | (see commits)                   |

## Branch Summary

| Branch      | Purpose                    | Last Updated |
| ----------- | -------------------------- | ------------ |
| `main`      | Stable integrated baseline | P00          |
| `prototype` | Frontend prototyping       | P00          |
| `fullstack` | Full-stack migration work  | Active       |

## P03 Summary and User-Confirmed Verification

Implemented the real authentication and application-account foundation:

- Better Auth 1.7.x with Google and GitHub OAuth, mounted at `/api/auth/*`.
- PostgreSQL/Drizzle persistence: Better Auth tables (`user`, `session`, `account`, `verification`) plus application tables (`accounts`, `onboarding_preferences`), migrations `0000_flimsy_salo.sql` and `0001_slippery_landau.sql`.
- Server-authoritative session retrieval; client session store projects the server snapshot.
- Account profile read/update with revision checks; onboarding preferences persisted atomically.
- Admin authorization from `accounts.is_admin` (server-side only).

**P03 manual OAuth verification — USER-REPORTED CONFIRMED:** The user explicitly confirmed that the requested manual P03 verification steps succeeded (Google OAuth, GitHub OAuth, session continuity, onboarding, profile persistence, sign-out). This is recorded as user-reported manual verification, **not** an automated test executed by this agent. OAuth setup was not repeated.

## P04 Summary and User-Confirmed Verification

Implemented canonical authenticated PostgreSQL project management while preserving deferred workspace capabilities through an explicit transitional boundary:

- Canonical `projects` table (`src/db/schema/projects.ts`) and migration `drizzle/0002_happy_kylun.sql`.
- Ownership via `accounts.id` UUID (`projects.owner_id` non-null FK, `ON DELETE restrict`); server resolves account through `requireAuthenticatedAccount()` (`src/server/auth/request-account.ts`). Browser-supplied owner ids are non-authoritative.
- Real server operations: list, get, draft creation (atomic with validated initial Discovery draft), rename, archive, restore, and provisional reversible delete, plus narrow typed transitional workspace metadata transitions (`src/server/project-lifecycle.ts`, `src/server/projects/store.ts`, `src/server/projects/records.ts`).
- Client-callable TanStack Start transport (`src/services/project-functions.ts`) with result unions and validated canonical project payloads; no owner/lifecycle/revision/timestamp mass assignment.
- Runtime service adapter `serverProjectService` (`src/services/project-client.ts`); demo mock project service retained only for isolated tests. New real accounts start empty.
- Transitional browser-local overlay `specenter.project-artifacts.v1` (`src/services/project-artifacts.ts`) paired with pure shared workspace mutations (`src/features/projects/domain/workspace-mutations.ts`).
- Project metadata concurrency uses integer `revision` with atomic SQL predicates (`expectedRevision` for rename/archive/restore/delete); artifact revisions remain separate.
- Deletion is provisionally reversible soft delete (`deleted_at`); UD04 unresolved.

**P04 manual verification — USER-REPORTED CONFIRMED:** The user explicitly confirmed that all seven requested manual P04 verification steps succeeded: project creation, refresh persistence, rename, archive and restore, deletion, cross-account isolation, and continuation into the existing planning workflow. This is recorded as **user-reported manual verification**, **not** a browser check independently executed by this agent.

## P05 Summary

Implemented authenticated, account-owned PostgreSQL persistence for Discovery and Tech Stack while preserving the existing product UI/UX:

- Extended `projects` (`src/db/schema/projects.ts`, migration `drizzle/0003_light_cerise.sql`): retained `discovery_draft` as canonical Discovery draft; added `confirmed_discovery`, `tech_stack_draft`, `feature_generation_handoff`, `discovery_write_revision`, `tech_stack_write_revision` with non-negative checks.
- Real server operations (`src/server/project-lifecycle.ts`, `src/server/projects/planning-store.ts`): `saveDiscoveryDraft`, `completeDiscovery`, `saveTechStackDraft`, `completeTechStackAndGenerateFeatures`; each transaction locks the owner-scoped project row, validates lifecycle/workspace lock/revisions + nested artifact content, and applies one conditional update.
- Server constructs canonical `ConfirmedDiscoveryContext` from validated draft + project + contextual defaults; all six question types and all answer metadata (other/custom/uncertain/optional/provenance/recommendationConfirmed/resolvedConflictIds/sequence/navigation) are preserved. Completion applies existing required-answer and conflict-resolution rules.
- Server validates Tech Stack categories/selections/custom technologies/static catalog refs/baseline/source Discovery revision/stack rotation/compatibility revision; completion recomputes deterministic compatibility, rejects conflicts and status mismatches (never converts `conflict`/`unverified`/`not-checked` to `compatible`), validates handoff identity/source copies/revisions/hierarchy/decomposition, and atomically persists stack + handoff + `features` stage. Same `operationId` retry returns committed state; conflicting reuse returns `conflict`.
- Reconfirmation semantics: identical/navigation-only Discovery reconfirmation preserves valid stack/handoff/features; changed requirements keep the stale stack draft for the existing “Requirements changed” flow, clear the outdated handoff, and return to `tech-stack`.
- Removed the four obsolete transition-only P05 types (`discovery-draft`, `discovery-completed`, `tech-stack-draft`, `tech-stack-completed`). Remaining later transitions validate P05 prerequisites where they advance/depend on them (`hasCompletePlanningSourceChain`; `prd-workspace-saved` requires existing `workspace`).
- Client transport/adapter (`src/services/project-functions.ts`, `src/services/project-client.ts`) requires `expectedRevision` + `expectedWriteRevision`; Discovery/Tech Stack pages serialize/queue saves, coordinate completion with pending saves, retain unsaved input on failure, and query-cache updates guard against out-of-order older responses.
- Overlay (`src/services/project-artifacts.ts`) retires P05 fields from active authority, decodes legacy v1 per-field preserving valid deferred artifacts and account/project scoping, preserves raw legacy keys on write, and keeps canonical P05/preview priority. Legacy `specenter.mock-projects.v1/v2` untouched (UD06); legacy P04 overlay content not auto-imported. Advanced P04 states displayed honestly without fabricated contexts/handoffs.
- Prototype generation remains deterministic/mocked: `mockDiscoveryService` (analysis/adaptive/recommendations) and `mockTechStackService` (recommendations/compatibility/feature seed generation) are not live AI.
- Focused P05 real PostgreSQL tests: persistence/independent read, validation, authorization/cross-account/admin non-bypass, concurrency (Discovery/Tech Stack saves, same-content metadata, rename/archive/delete/workspace-lock races), atomic rollback, reconfirmation, legacy states, overlay/cache compatibility, P04 regressions.

## Completed Migration Responsibilities

- P03: M01 Auth, M02 Session, M04 Account, M20 Onboarding (see `migration-matrix.md`).
- P04: M03 Projects CRUD/ownership/lifecycle persisted; M03 remainder then P05–P10.
- P05: M03 Discovery/Tech Stack operations persisted; M05 Discovery persistence complete (AI generation remains mock/P06); M06 Tech Stack persistence complete (AI recommendation/feature generation remains mock/P06–P07). M07–M22 remain owned by later phases.
- Deferred P07–P10 workspace artifacts still use browser-local overlay `specenter.project-artifacts.v1`; later transitions validate only persisted P05 source chain, not browser-local artifact evidence.

## Verification Results (P05 final)

- Typecheck (`pnpm typecheck`): PASS.
- Lint (`pnpm lint`): PASS (0 errors; existing repository warnings only).
- Format (`pnpm format:check`): FAIL only for pre-existing/user-owned `docs/prompts/p1.md`, user-modified `docs/prompts/p2.md`, and pre-existing `drizzle/meta/0001_snapshot.json`; all P05 files formatted.
- Unit tests (`pnpm test`): 1135 pass, 1 fail — pre-existing unrelated `tests/unit/billing-ui.test.tsx` F19 usage-dialog copy assertion remains visible.
- Focused P05 real PostgreSQL integration (`tests/unit/planning-artifacts-integration.test.ts`): PASS (9 tests) — persistence, validation, authorization, concurrency, atomicity, reconfirmation, legacy states.
- P05 workspace compatibility integration (`tests/unit/project-workspace-compatibility-integration.test.tsx`): PASS — service → authenticated server → PostgreSQL → deferred overlay.
- P04 persistence integration (`tests/unit/project-persistence-integration.test.ts`): PASS — CRUD/ownership/lifecycle/constraints with removed transitions and later-transition prerequisites.
- Adapter/validation/UI suites (`project-service-adapter.test.tsx`, `project-validation.test.ts`, F25, discovery flow, tech-stack persistence/selection/recommendations, planning-reference): PASS.
- Database boundary integration (`tests/unit/database-integration.test.ts` via `node scripts/verify-db.mjs`): PASS (8 tests).
- Database verification (`node scripts/verify-db.mjs`): PASS (`Results: 10 passed, 0 failed`).
- Migration generation/review/apply/rerun/consistency: PASS (`drizzle/0003_light_cerise.sql`; `pnpm db:migrate` rerun applies nothing; `pnpm db:check` PASS; 4 migrations recorded).
- Existing auth/account/project data preservation: PASS (before/after: 2 users, 2 accounts, 1 project; existing project rev 32/stage workspace/discovery_draft intact; P05 integration tests cleaned all test rows).
- Production build (`pnpm build`): PASS.
- Server-only boundary: PASS (build succeeds with Vite `importProtection`; client assets contain no PostgreSQL/Drizzle init, `src/server/**`/server persistence, DB credentials, or auth secret values).
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded by phase instructions).
- Manual UI checklist: PENDING MANUAL VERIFICATION (see `docs/backend/phases/P05.md`).

## Remaining Limitations

- Real AI generation for Discovery analysis/questions/recommendations, Tech Stack recommendation, and Feature Generation remains mocked/deterministic (P06/P07); P05 persists validated prototype source context/handoff only.
- Deferred workspace artifacts (Feature Canvas, Wireframe, PRD, AC, Design, Build, Assistant state) remain browser-local and do not sync across devices; P07–P10 own persistence and full server-side artifact validation. Later transitions validate lifecycle/P05 source-chain prerequisites only.
- Legacy P04 overlay content containing P05 artifacts is preserved raw but not authoritative and not automatically imported to PostgreSQL (no approved policy; UD06 unresolved).
- Existing advanced P04 rows without P05 artifacts are preserved honestly; no fabrication or silent regression. Legacy workspace rows can continue deferred workspace saves; `features`/`tech-stack` rows without prerequisites reject later transitions until canonical flow is completed.
- Account deletion unavailable until project/billing ownership policies exist (D29); UD04 retention unresolved (provisional soft delete).
- Plan entitlements (UD03) unresolved; no server-side project-limit enforcement until P12.
- UD02 usage accounting unit, UD06 prototype migration, UD08 admin provisioning remain unresolved; UD07 default model id configured (`specenter`) but gateway not wired until P06.
- Playwright E2E specs still seed legacy mock-session storage; not updated/run (excluded).
- Manual UI verification for P05 pending (automated browser QA not permitted in phase).

## Manual Verification Requirements (P05 checklist)

See `docs/backend/phases/P05.md` → “Manual Verification Checklist (P05)”. Summary: create disposable project; answer multiple Discovery answer types; refresh and verify saved answers/navigation; complete Discovery and open Tech Stack; modify selections/add custom tech; refresh stack persistence; complete Tech Stack and verify existing Feature Canvas flow opens; open same project in an independent browser session with same account and confirm canonical Discovery/Tech Stack data. Do not repeat P03/P04 checks.

## Unresolved User Decisions

- UD02 (usage accounting unit): UNRESOLVED; P06 scope.
- UD03 (plan entitlements): UNRESOLVED; P12 server enforcement.
- UD04 (project deletion retention): UNRESOLVED; provisional soft delete implemented; P05 artifacts live on retained project row.
- UD06 (legacy prototype/P04 overlay migration): UNRESOLVED; legacy `specenter.mock-projects.*` and P04 overlay content preserved untouched/not auto-imported.
- UD08 (admin role provisioning): UNRESOLVED; secure boundary only.
- UD01, UD05, UD09 unchanged.

## Key Artifacts

| Document                   | Path                                   |
| -------------------------- | -------------------------------------- |
| Repository Audit           | `docs/backend/repository-audit.md`     |
| Migration Matrix           | `docs/backend/migration-matrix.md`     |
| Architecture Baseline      | `docs/backend/architecture.md`         |
| Data Model                 | `docs/backend/data-model.md`           |
| Workflows                  | `docs/backend/workflows.md`            |
| Decisions                  | `docs/backend/decisions.md`            |
| Roadmap                    | `docs/backend/roadmap.md`              |
| Database                   | `docs/backend/database.md`             |
| Authentication             | `docs/backend/authentication.md`       |
| Projects (P04)             | `docs/backend/projects.md`             |
| Planning Persistence (P05) | `docs/backend/planning-persistence.md` |
| Progress                   | `docs/backend/progress.md`             |
| P00 Handoff                | `docs/backend/phases/P00.md`           |
| P01 Handoff                | `docs/backend/phases/P01.md`           |
| P02 Handoff                | `docs/backend/phases/P02.md`           |
| P03 Handoff                | `docs/backend/phases/P03.md`           |
| P04 Handoff                | `docs/backend/phases/P04.md`           |
| P05 Handoff                | `docs/backend/phases/P05.md`           |

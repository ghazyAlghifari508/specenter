# Specenter — Full-Stack Migration Progress

## Current State

| Field                  | Value                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Current branch         | `fullstack`                                                                                                                   |
| Baseline commit        | `5617043`                                                                                                                     |
| P04 starting HEAD      | `1a64116`                                                                                                                     |
| P04 final commit       | `2bdc825` (user subsequently pushed; P05 started from `a1bc96a`)                                                              |
| P05 starting HEAD      | `a1bc96a`                                                                                                                     |
| P05 final commit       | `71e2f60` (user-reported manual P05 verification succeeded)                                                                   |
| P06 starting HEAD      | `71e2f60`                                                                                                                     |
| Latest completed phase | P06 (user confirmed the manual verification checklist; user-reported)                                                         |
| Current phase          | P07 (implementation complete; manual verification pending)                                                                    |
| Next phase             | P07 — Feature Generation & Feature Canvas                                                                                     |
| Outstanding blockers   | None technical                                                                                                                |
| Pending decisions      | See `decisions.md` (UD01–UD09; UD04 deletion retention, UD02 usage unit, UD06 legacy migration, UD08 provisioning unresolved) |

## Phase History

| Phase | Status                                                                       | Branch      | SHA                             |
| ----- | ---------------------------------------------------------------------------- | ----------- | ------------------------------- |
| P00   | ✅ Complete                                                                  | `fullstack` | `bc149fe`                       |
| P01   | ✅ Complete                                                                  | `fullstack` | `5617043`                       |
| P02   | ✅ Complete                                                                  | `fullstack` | (see commits)                   |
| P03   | ✅ Complete (implementation)                                                 | `fullstack` | (see commits)                   |
| P04   | ✅ Complete (implementation)                                                 | `fullstack` | `2bdc825` + user push `a1bc96a` |
| P05   | ✅ Complete (implementation; user-reported manual verified)                  | `fullstack` | `71e2f60`                       |
| P06   | ✅ Complete (manual UI checklist confirmed by user)                          | `fullstack` | (see commits)                   |
| P07   | Implementation and automated verification complete; manual checklist pending | `fullstack` | `400e3e2`                       |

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
- Prototype generation remained deterministic/mocked during P05; P06 subsequently replaced Discovery and Tech Stack recommendation runtime paths with real AI (see P06 summary).
- Focused P05 real PostgreSQL tests: persistence/independent read, validation, authorization/cross-account/admin non-bypass, concurrency (Discovery/Tech Stack saves, same-content metadata, rename/archive/delete/workspace-lock races), atomic rollback, reconfirmation, legacy states, overlay/cache compatibility, P04 regressions.

**P05 manual verification — USER-REPORTED CONFIRMED:** the user explicitly confirmed that all requested P05 manual verification steps succeeded. Recorded as user-reported manual verification, not an independently executed automated browser check.

## P06 Summary

Implemented the real AI execution, operation tracking, usage measurement, and durable worker foundation while preserving P05 artifact authority and the existing UI:

- Server-only 9Router gateway (`src/server/ai/config.ts`, `provider.ts`, `execution.ts`, `runtime.ts`, `errors.ts`, `usage.ts`): lazy config, normalized base URL, manual-redirect fetch wrapper, non-streaming `data: [DONE]` normalization (including concatenated marker verified live), native structured output via AI SDK 7 `generateText` + `Output.object`, real streaming via `streamText` `partialOutputStream`/`textStream`, `maxRetries: 0`, cancellation/timeout signals, safe error mapping, normalized usage (including reasoning token detail).
- AI operation persistence (`src/db/schema/ai.ts`; migrations `drizzle/0004_last_santa_claus.sql`, `drizzle/0005_ai_worker_inputs.sql`): `execution_operations`, `execution_operation_attempts`, `usage_records` with atomic state transitions, idempotent operation id/fingerprint conflicts, per-attempt unique usage, validated `executable_input`, safe errors, no commercial credit/balance fields.
- Discovery real AI handlers (`src/server/ai/discovery-operations.ts`, `discovery-prompts.ts`, `discovery-schemas.ts`): idea analysis (account-scoped), adaptive/follow-up questions (preserve existing answered question definitions, reject collisions), single recommendation, recommend-all (atomic batch, manual/confirmed answer preservation, follow-up recommendation phase, shared operation attempt budget), stale-context rejection, cancellation.
- Tech Stack real AI handlers (`src/server/ai/tech-stack-operations.ts`): canonical confirmed Discovery grounding, deterministic template category coverage, static catalog validation, manual/null selection semantics, category retry isolation, stale Discovery/Stack/project rejection, deterministic compatibility retained.
- Authenticated transport and runtime adapters (`src/services/ai-functions.ts`, `discovery-client.ts`, `tech-stack-client.ts`, `src/server/ai/operation-control.ts`, `durable-operations.ts`): server functions with dynamic server-only imports; runtime pages default to `serverDiscoveryService` / `serverTechStackService`; Discovery no longer silently falls back to fixtures on failure; `generateFeatures` remains explicitly prototype via `buildPrototypeFeatureHandoff()`.
- Durable worker foundation (`worker/index.ts`, `worker-entry.ts`, `worker-runtime.ts`, `worker-handler.ts`, `queue.ts`, `worker-protocol.ts`; `pnpm worker` via declared `tsx`): pg-boss v12 queue `ai-operation-execute`, minimal `{ operationId }` payload, validated executable input/revision checks, pre-claim validation, atomic claim, 500ms persisted cancellation monitor, bounded concurrency 2, usage/attempt recording, duplicate-delivery skip, graceful shutdown, independent of web process.
- Interim access policy (`access-policy.ts`): authenticated active account, project ownership/deletion, reserved P12 entitlement hook, 3 active-operation safeguard, 256 KiB transient input cap, per-operation timeout/output/attempt budgets; no mock billing trust or fabricated paid quotas.
- Reusable SSE streaming transport helper (`streaming-transport.ts`) with cancellation/safe error events; no P06 UI streaming consumer and no generic prompt proxy. Live verification observed incremental provider chunks through the helper.
- Documentation: `docs/backend/ai-execution.md`, `worker/README.md`, `docs/backend/phases/P06.md`, and updates to architecture/data-model/workflows/decisions/database/migration-matrix/planning-persistence/progress.

## Completed Migration Responsibilities

- P03: M01 Auth, M02 Session, M04 Account, M20 Onboarding (see `migration-matrix.md`).
- P04: M03 Projects CRUD/ownership/lifecycle persisted; M03 remainder then P05–P10.
- P05: M03 Discovery/Tech Stack operations persisted; M05 Discovery persistence complete; M06 Tech Stack persistence complete.
- P06: M05 Discovery AI generation complete (idea analysis, adaptive/follow-up questions, single/recommend-all answers); M06 Tech Stack recommendations + category retry complete and real provider/worker verified. P07 adds durable Feature Generation. Compatibility remains deterministic domain logic. M07–M22 remain owned by later phases.
- Deferred P07–P10 workspace artifacts (Feature Canvas, Wireframe, PRD, AC, Design, Build, Assistant state) still use browser-local overlay `specenter.project-artifacts.v1`; later transitions validate only persisted P05/P06 source chain, not browser-local artifact evidence.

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
- Manual UI checklist (P05): USER-REPORTED CONFIRMED (not agent-executed browser QA).

## Verification Results (P06 current)

- Typecheck (`pnpm typecheck`): PASS.
- Lint (`pnpm lint`): PASS (0 errors; existing repository warnings only).
- Format (`pnpm format:check`): FAIL only for pre-existing/user-owned `docs/prompts/p1.md`, user-owned `docs/prompts/p2.md`, `docs/prompts/p3.md` (user-modified), and pre-existing `drizzle/meta/0001_snapshot.json`; all P06 files formatted.
- Full unit suite (`pnpm test`, live tests gated off): 1210 passed, 1 pre-existing unrelated fail (`tests/unit/billing-ui.test.tsx` F19), 3 skipped (opt-in live suite) — 1214 total.
- Focused P06 deterministic/provider-double suites: `ai-provider`, `ai-execution-retries`, `ai-execution-stream`, `ai-stream-cleanup`, `ai-discovery-analysis`, `ai-discovery-schemas`, `ai-discovery-signal`, `ai-operation-cancellation`, `ai-operations-integration`, `ai-discovery-regressions`, `ai-tech-stack-validation`, `ai-tech-stack-operations`, `ai-service-adapters`, `ai-streaming-transport`, `ai-worker-entry`, `ai-worker-integration` PASS.
- Opt-in live 9Router verification (`RUN_AI_LIVE_TESTS=1 pnpm exec vitest run tests/unit/ai-live-provider.test.ts`, model `specenter`): PASS (3 tests; 13 real provider requests observed in logs bounded to text/structured/streaming probes + Discovery analysis/adaptive/follow-up/single/recommend-all + Tech Stack interactive/category-retry/worker durable). Actual incremental streaming chunks (>1) and reported usage through SSE helper verified; adaptive repair retry exercised once.
- Migration `0004`/`0005`: applied; rerun pending final command check; `pnpm db:check` PASS; `node scripts/verify-db.mjs` PASS (`10 passed, 0 failed`).
- Standalone worker startup (`pnpm worker`): starts queue `ai-operation-execute` with concurrency 2 and no web-process dependency; graceful stop verified via worker integration/entry tests (Windows console signal delivery note below).
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded by phase instructions).
- Manual P06 UI checklist: PENDING MANUAL VERIFICATION (see `docs/backend/phases/P06.md`).

## Remaining Limitations

- P07 uses the configured provider and pg-boss queue for Feature Generation. The original prototype helper is retained for isolated fixtures.
- P06 worker recovery is foundational only: orphaned-operation reconciliation, redrive/dead-letter tooling, long-running workflow orchestration, and production reliability hardening remain P11. Provider execution is not exactly-once; local operation/usage finalization is idempotent.
- P06 commercial entitlement/quota enforcement is not implemented (UD02/UD03 unresolved); interim operational safeguards are not subscription limits. No token-to-credit conversion exists.
- Streaming transport helper and execution boundary are implemented/live-verified, but no P06 product UI consumes streaming yet; P08–P10 will add operation-specific authenticated streaming routes.
- Platform-dependent console signal delivery limited direct `pnpm worker` SIGTERM observation on Windows; graceful shutdown logic is covered by worker-handle integration and signal lifecycle unit tests.
- The user confirmed the P06 manual UI checklist. P07 browser verification remains pending.
- Deferred workspace artifacts (Feature Canvas, Wireframe, PRD, AC, Design, Build, Assistant state) remain browser-local and do not sync across devices; P07–P10 own persistence and full server-side artifact validation. Later transitions validate lifecycle/P05 source-chain prerequisites only.
- Legacy P04 overlay content containing P05 artifacts is preserved raw but not authoritative and not automatically imported to PostgreSQL (no approved policy; UD06 unresolved).
- Existing advanced P04 rows without P05 artifacts are preserved honestly; no fabrication or silent regression. Legacy workspace rows can continue deferred workspace saves; `features`/`tech-stack` rows without prerequisites reject later transitions until canonical flow is completed.
- Account deletion unavailable until project/billing ownership policies exist (D29); UD04 retention unresolved (provisional soft delete).
- Plan entitlements (UD03) unresolved; no server-side project-limit enforcement until P12.
- UD02 usage accounting unit, UD06 prototype migration, UD08 admin provisioning remain unresolved; UD07 default model id (`specenter`) and gateway wiring are implemented in P06, while plan-based model tiers/entitlements remain unresolved (UD03).
- Playwright E2E specs still seed legacy mock-session storage; not updated/run (excluded).
- P05 and P06 manual verification are user-reported confirmed. The P07 manual checklist is in [P07](phases/P07.md).

## Manual Verification Requirements

- P05 checklist: see `docs/backend/phases/P05.md` (user-reported confirmed; not repeated here).
- P06 checklist: see `docs/backend/phases/P06.md` → “Manual Verification Checklist (P06)” (pending). Summary: start `pnpm dev` and `pnpm worker`; create disposable project; verify real idea analysis, adaptive/follow-up questions, single/recommend-all recommendations, cancellation, Discovery completion, real Tech Stack recommendation/category retry, deterministic compatibility, refresh persistence, worker-backed durable operation/status/result/usage, graceful worker stop, and existing Feature Canvas transition. Do not repeat P03/P04/P05 setup checks.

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
| AI Execution (P06)         | `docs/backend/ai-execution.md`         |
| Worker                     | `worker/README.md`                     |
| P06 Handoff                | `docs/backend/phases/P06.md`           |
| Progress                   | `docs/backend/progress.md`             |
| P00 Handoff                | `docs/backend/phases/P00.md`           |
| P01 Handoff                | `docs/backend/phases/P01.md`           |
| P02 Handoff                | `docs/backend/phases/P02.md`           |
| P03 Handoff                | `docs/backend/phases/P03.md`           |
| P04 Handoff                | `docs/backend/phases/P04.md`           |
| P05 Handoff                | `docs/backend/phases/P05.md`           |

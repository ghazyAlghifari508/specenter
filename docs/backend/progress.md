# Specenter — Full-Stack Migration Progress

## Current State

| Field                  | Value                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------- |
| Current branch         | `fullstack`                                                                             |
| Baseline commit        | `5617043`                                                                               |
| P04 starting HEAD      | `1a64116`                                                                               |
| P04 final commit       | `2bdc825` (user subsequently pushed; P05 started from `a1bc96a`)                        |
| P05 starting HEAD      | `a1bc96a`                                                                               |
| P05 final commit       | `71e2f60` (user-reported manual P05 verification succeeded)                             |
| P06 starting HEAD      | `71e2f60`                                                                               |
| P07 starting HEAD      | `2f49694`                                                                               |
| P07 final commit       | `400e3e2` + `306968c`; user-reported manual verification succeeded                      |
| P08 starting HEAD      | `8a7b870`                                                                               |
| Latest completed phase | P14 (implementation and automated verification; manual verification deferred)           |
| Current phase          | P14 (implementation complete; commercial configuration and manual verification pending) |
| Next phase             | None — P00–P14 implementation complete                                                  |
| Outstanding blockers   | None technical                                                                          |
| Pending decisions      | See `decisions.md` (UD01–UD09; UD05 version retention remains unresolved)               |

## Phase History

| Phase | Status                                                                                                         | Branch      | SHA                             |
| ----- | -------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------- |
| P00   | ✅ Complete                                                                                                    | `fullstack` | `bc149fe`                       |
| P01   | ✅ Complete                                                                                                    | `fullstack` | `5617043`                       |
| P02   | ✅ Complete                                                                                                    | `fullstack` | (see commits)                   |
| P03   | ✅ Complete (implementation)                                                                                   | `fullstack` | (see commits)                   |
| P04   | ✅ Complete (implementation)                                                                                   | `fullstack` | `2bdc825` + user push `a1bc96a` |
| P05   | ✅ Complete (implementation; user-reported manual verified)                                                    | `fullstack` | `71e2f60`                       |
| P06   | ✅ Complete (manual UI checklist confirmed by user)                                                            | `fullstack` | (see commits)                   |
| P07   | ✅ Complete (implementation; user-reported manual verified)                                                    | `fullstack` | `400e3e2` + `306968c`           |
| P08   | ✅ Complete (manual verification user-confirmed)                                                               | `fullstack` | (P08 commits)                   |
| P09   | ✅ Complete (manual verification user-confirmed)                                                               | `fullstack` | (P09 commits)                   |
| P10   | Implementation and automated verification complete; manual checklist pending                                   | `fullstack` | (P10 commits)                   |
| P11   | Implementation and automated verification complete; manual checklist pending                                   | `fullstack` | (P11 commits)                   |
| P12   | Implementation and automated verification complete; commercial configuration pending; manual checklist pending | `fullstack` | (P12 commits)                   |
| P13   | ✅ Complete (implementation and automated verification; manual deferred)                                       | `fullstack` | `9d2e0c8`                       |
| P14   | ✅ Complete (implementation and automated verification; manual deferred)                                       | `fullstack` | (P14 commits)                   |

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

## P08 Summary

Implemented real Spec and Acceptance Criteria generation with durable execution, canonical PostgreSQL persistence and immutable version history, server-authoritative acceptance, revision-safe editing, and canonical Spec-to-AC freshness, while preserving the existing workspace UI:

- Canonical storage (`src/db/schema/workspace.ts`; migrations `drizzle/0007_wet_puma.sql`, `0008_big_psynapse.sql`): `prd_documents`, `prd_versions`, `ac_documents`, `ac_versions` with project ownership FKs, unique current-document-per-project, per-document version sequences, partial unique generation-acceptance identities, integer write revisions and non-negative checks.
- Real durable generation (`spec.generate-document`, `ac.generate-criteria`): server-only source resolution and trusted prompts (`src/server/ai/spec-generation.ts`, `ac-generation.ts`), registration/recovery (`spec-operations.ts`, `ac-operations.ts`), reuse of the existing `ai-operation-execute` queue/worker and `{ operationId }` payloads, bounded structured output with repair, and operation-specific limits (Spec 240s/24k/3 attempts, AC 180s/14k/3 attempts; queue expiration raised to 300s).
- Spec output: bounded model outline (`SpecModelDocumentSchema`) converted deterministically to editor JSON, validated against the actual installed Tiptap extensions with safety and bounds (`src/features/prd/domain/document-validation.ts`), stable requirement identity, and validated section mappings.
- AC output: bounded logical criteria (`AcModelOutputSchema`), server-assigned criterion identity/display ids/order, scenario and rule semantics, feature/requirement reference resolution and rejection of unknown references, honest coverage and partial-generation semantics.
- Server-authoritative acceptance: only stored successful owner-scoped operations initialize Spec/AC in one transaction with their initial version (`src/server/projects/spec-store.ts`, `ac-store.ts`); duplicate acceptance preserves later edits and uses no additional provider usage.
- Canonical editing/history: narrow save/checkpoint/proposal/restore contracts (`src/schemas/workspace.ts`, `src/server/projects/workspace-operations.ts`, transport in `project-functions.ts`), write-revision concurrency, immutable snapshots, comparison from snapshots, restoration with provenance, and per-requirement drift digests.
- Runtime integration: production adapters (`src/services/spec-generation-client.ts`, `ac-generation-client.ts`), durable start/status/poll/recovery/acceptance in `src/features/generation/generation-manager.ts`, account-scoped state, and SessionStorage no longer proving Spec/AC operation existence.
- Overlay retirement: Spec/AC documents, versions, generation results and P08 freshness fields removed from active LocalStorage authority while deferred conversations, Design, Build and assistant state remain; legacy raw data is preserved and not uploaded (UD06).
- Documentation: `docs/backend/workspace-persistence.md`, `docs/backend/phases/P08.md`, and updates to architecture/data-model/workflows/decisions/database/ai-execution/migration-matrix/progress and `worker/README.md`.

**P08 manual verification — USER-REPORTED CONFIRMED:** the user explicitly confirmed that all requested manual P08 verification steps succeeded. Recorded as user-reported manual verification, not an independently executed browser check by this agent.

## P09 Summary

Implemented real AI Design generation with durable execution, canonical PostgreSQL Design content/layout/history, server-authoritative acceptance, independent revisions and a parser-based HTML safety boundary, while preserving the existing Design canvas and editing UX:

- Canonical storage (`src/db/schema/design.ts`; migration `drizzle/0009_shocking_martin_li.sql`): `design_directions`, `design_artifacts` (content + layout with independent write revisions) and `design_versions` (immutable snapshots with direction and exact source provenance), project ownership FKs, unique identities and partial unique generation acceptance.
- Real durable generation (`design.generate-screens`): server-only source resolution over canonical Spec, AC, Feature Canvas, Wireframe and Design Direction with AC/Spec freshness rules; a trusted prompt; a bounded screen manifest followed by per-screen HTML calls (concurrency 2) sharing one operation deadline, cancellation signal, usage hooks and a 14-call global budget; strict HTML/CSS validation with bounded repair and no prototype fallback.
- HTML safety: parser-based allowlist/CSS/URL/bounds validation (`src/features/design/domain/html-safety.ts`) for generated, manually edited, proposed and restored HTML, preserving `sandbox=""` display isolation and the trusted `allow-scripts` editing bridge.
- Server-authoritative acceptance: `acceptDesignGenerationRow` in `src/server/projects/design-store.ts` accepts only successful stored operations in one transaction (project → Spec → AC → Direction → artifact), creates the artifact, initial layout and initial version atomically and is idempotent without resetting edits.
- Canonical editing/history: independent content/layout mutations, checkpoints, proposal application, restoration with layout reconciliation, owner-scoped version retrieval and derived `designNeedsReview`.
- Runtime integration: production adapter `src/services/design-generation-client.ts`, durable start/status/recovery/acceptance in `generation-manager.ts`, and Design no longer uses SessionStorage as operation proof.
- Overlay retirement: Design content, direction, layout and history authority removed from LocalStorage while deferred Design Assistant proposal metadata, Build state and other deferred artifacts are preserved; legacy raw data is untouched (UD06).
- Documentation: `docs/backend/design-persistence.md`, `docs/backend/phases/P09.md`, and updates to architecture/data-model/workflows/decisions/database/ai-execution/workspace-persistence/migration-matrix/progress and `worker/README.md`.

## P10 Summary

Implemented real AI Build plan generation with durable execution, canonical PostgreSQL plan/progress/layout persistence, immutable version history, server-authoritative acceptance and narrow revision-checked mutations, while preserving the existing Build workspace UI:

- Canonical storage (`src/db/schema/build.ts`; migration `drizzle/0010_familiar_meggan.sql`): `task_artifacts` (plan content, implementation progress and layout with independent integer write revisions, captured source provenance, review acknowledgment) and `task_versions` (immutable snapshots with historical provenance and partial-unique generation/proposal identities), project ownership FKs.
- Real durable generation (`build.generate-plan`): server-only source resolution over canonical Spec, AC, Feature Canvas, accepted Tech Stack and applicable Design with AC/Design freshness rules and existing coverage/validity preconditions; one bounded structured call with repair; a bounded model contract; server-constructed identities/status/layout/provenance; full reference and dependency-graph validation; no prototype fallback.
- Server-authoritative acceptance: `acceptBuildGenerationRow` accepts only successful stored operations in one transaction (project → Spec → AC → Design → Build), creates the artifact, initial layout, board order, progress state and initial version atomically and is idempotent without resetting edits.
- Canonical workspace: independent plan/progress/layout mutations with write-revision preconditions, checkpoints, proposal application, restoration, owner-scoped retrieval and derived `tasksNeedsReview`.
- Runtime integration: production adapter `src/services/build-generation-client.ts`, durable start/status/recovery/acceptance in `generation-manager.ts`, and the task workspace page persisting through canonical mutations.
- Overlay retirement: Build content, progress, layout and history authority removed from LocalStorage while deferred Build conversations/proposals and the prototype CLI simulation are preserved under a strict deferred-only projection; legacy raw data is untouched (UD06).
- Documentation: `docs/backend/build-persistence.md`, `docs/backend/phases/P10.md`, and updates to architecture/data-model/workflows/decisions/database/workspace-persistence/design-persistence/migration-matrix/roadmap/progress and `worker/README.md`.

## P11 Summary

Implemented durable execution reliability around the existing P06–P10 architecture without replacing it:

- Execution ownership on `execution_operations` (`execution_owner`, fencing `execution_generation`, `lease_expires_at`, `last_heartbeat_at`, `dispatch_attempts`, `recovery_attempts`, `interruption_reason`; migration `drizzle/0011_material_night_nurse.sql`), with SQL-enforced fencing for attempt creation, lease renewal, success, failure and terminal cancellation.
- Idempotent dispatch: the pg-boss job id equals the operation id; the operation row is the dispatch intent; bounded reconciliation replaces missing/terminal jobs and terminalizes after the dispatch budget.
- Recovery coordinator inside the standalone worker: bounded indexed orphan detection, row-locked recovery transitions, safe requeue only before any provider attempt, conservative `interrupted` outcome after ambiguous provider execution, cancellation-orphan finalization, abandoned-attempt reconciliation with unknown usage, and a server-only operational read model.
- Worker lifecycle: readiness distinct from liveness, draining, `offWork`, graceful stop with provider abort at the deadline, nonterminal handoff to recovery, single resource close.
- Generation manager: queued versus running presentation, bounded status backoff, interrupted presentation, and correct retry responsibility (acceptance/status/new generation).
- Documentation: `docs/backend/execution-recovery.md`, `docs/backend/phases/P11.md`, `docs/backend/manual-verification.md`, and updates to ai-execution/architecture/data-model/database/workflows/decisions/migration-matrix/roadmap/progress and `worker/README.md`.

## P12 Summary

Implemented the billing vertical slice on top of the P02–P11 foundation
(details in [billing.md](billing.md) and [phases/P12.md](phases/P12.md)):

- Canonical PostgreSQL billing schema (migration `drizzle/0012_sudden_chat.sql`):
  `subscriptions`, `payment_orders`, `payment_events`, `usage_periods`,
  `usage_ledger`, with ownership FKs, unique idempotency constraints, checks and
  indexes.
- Authoritative pricing/entitlement catalog: plan identity, project limits and
  features from the shared pricing catalog; payable Midtrans amounts are
  explicitly configured IDR integers (no exchange rate) and unconfigured
  amounts make checkout unavailable.
- Effective subscription resolution by server time (expired periods are not
  entitled), idempotent Free initialization, and atomic project-limit
  enforcement under an account-scoped advisory lock.
- Commercial usage policy boundary (explicitly disabled until UD01/UD02/UD03/
  UD09 approval), usage periods, atomic reservation at operation registration,
  idempotent settlement/release and recovery-cycle reconciliation; provider
  token usage remains separate.
- Real Midtrans Snap sandbox checkout, immutable purchase snapshots,
  idempotent payment orders, signed notification endpoint with provider status
  verification, explicit payment state machine, deduplicated events, and
  atomic verified subscription activation with unresolved transitions marked
  for review.
- Billing UI reads canonical server data (dashboard, checkout, payment status,
  history) while production defaults to the canonical service; prototype
  billing remains only as isolated test fixtures. Billing F19 root cause fixed.

## P14 Summary

Completed the final hardening and release-preparation phase (details in
[phases/P14.md](phases/P14.md), [deployment.md](deployment.md),
[security.md](security.md), [backup-restore.md](backup-restore.md),
[operations.md](operations.md) and [release-readiness.md](release-readiness.md)):

- **M21 Contact implemented:** server-side strict validation, bounded fields,
  header-injection-safe normalization, process-local rate limiting, duplicate
  idempotency and a provider-neutral HTTPS delivery adapter. Unconfigured
  delivery reports itself unavailable; no fake success and no database inbox.
- **Production configuration validation:** `src/server/config/production.ts`
  classifies required core, optional integrations, commercial and
  development-only configuration without echoing values.
- **Health endpoints:** minimal public liveness (`/api/health`) and readiness
  (`/api/ready`, configuration + bounded database probe) in the server entry.
- **Security headers:** CSP (documented exceptions), nosniff, frame denial,
  referrer and permissions policies, and HSTS only over HTTPS.
- **Confirmed production defect fixed:** the build compiled JSX with the
  development runtime while the runtime used production React, crashing every
  SSR page (`jsxDEV is not a function`). `scripts/build.mjs` now forces
  `NODE_ENV=production` for the Vite build; the production server was re-verified.
- **Deployment assets hardened:** web+worker+migration image, supervised worker
  service, controlled migration step, Caddy proxy, healthchecks and graceful
  stop periods.
- **Backup/restore:** executable backup and guarded restore scripts plus a real
  disposable-database drill (27 tables, 40 foreign keys, 87 indexes and 14
  migrations preserved; representative data and the application read path verified).
- **Runtime authority audit and honesty cleanup:** deferred assistant behavior is
  labeled as a local preview; stale prototype copy was corrected; the migration
  matrix reflects actual runtime behavior.
- **Verification:** typecheck, lint, focused P14 suites, production build,
  production server HTTP checks and PostgreSQL checks are recorded in
  [phases/P14.md](phases/P14.md).

## Completed Migration Responsibilities

- P03: M01 Auth, M02 Session, M04 Account, M20 Onboarding (see `migration-matrix.md`).
- P04: M03 Projects CRUD/ownership/lifecycle persisted; M03 remainder then P05–P10.
- P05: M03 Discovery/Tech Stack operations persisted; M05 Discovery persistence complete; M06 Tech Stack persistence complete.
- P06: M05 Discovery AI generation complete (idea analysis, adaptive/follow-up questions, single/recommend-all answers); M06 Tech Stack recommendations + category retry complete and real provider/worker verified. P07 adds durable Feature Generation. Compatibility remains deterministic domain logic. M07–M22 remain owned by later phases.
- Deferred workspace artifacts (assistant conversations/proposals, Build Assistant metadata and prototype CLI state) still use the browser-local overlay `specenter.project-artifacts.v1`; Feature Canvas/Wireframe (P07), Spec/AC (P08), Design (P09) and Build (P10) are canonical.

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

## Verification Results (P08 current)

- Typecheck (`pnpm typecheck`): PASS.
- Lint (`pnpm lint`): PASS (0 errors; existing repository warnings only).
- Format (`pnpm format:check`): all P08 files formatted. Repository-wide check still reports the pre-existing unformatted user-owned prompt files (`docs/prompts/p1.md`–`p4.md`) and `drizzle/meta/0001_snapshot.json` (known baseline; not modified by P08).
- Full unit suite (`pnpm test`, live tests gated off): 1,228 passed, 1 pre-existing unrelated fail (`tests/unit/billing-ui.test.tsx` F19), 4 skipped (3 P06 opt-in live suites + P08 opt-in live suite).
- P08 focused deterministic tests: `p08-workspace-validation.test.ts` (12), `p08-generation-manager.test.tsx` (durable recovery, no false interrupted state, unaccepted-result acceptance, cancellation, account isolation) and `p08-workspace-integration.test.ts` (real PostgreSQL + real worker handler + deterministic provider doubles) PASS.
- P08 opt-in live 9Router verification (`RUN_P08_LIVE_TEST=1 pnpm exec vitest run tests/unit/p08-live-generation.test.ts`): PASS. One real Spec generation and one real AC generation were requested, executed by the real worker against model `specenter`, accepted, and persisted. Provider usage records were present for both operations; exact attempt counts were not retained after test cleanup.
- Migration generation/review/apply/rerun: PASS (`drizzle/0007_wet_puma.sql`, `drizzle/0008_big_psynapse.sql`; 8 migrations recorded; a second `pnpm db:migrate` applied nothing). `pnpm db:check` PASS; `node scripts/verify-db.mjs` PASS (`10 passed, 0 failed`).
- Existing data preservation: PASS by before/after evidence. Before migration: 2 users, 2 accounts, 6 projects, 20 execution operations, 26 attempts, 26 usage records, 7 migrations. After migration and rerun: identical counts plus four empty P08 tables and 8 migrations.
- Production build (`pnpm build`): PASS.
- Standalone worker startup (`pnpm worker`): PASS (queue `ai-operation-execute`, concurrency 2, no web-process dependency). Graceful stop is covered by worker integration/entry tests (`startAiWorker(...).stop()`), since Windows console signal delivery is platform-dependent.
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded by phase instructions).
- Manual P08 UI checklist: PENDING MANUAL VERIFICATION (see `docs/backend/phases/P08.md`).

## Verification Results (P09 current)

- Typecheck (`pnpm typecheck`): PASS.
- Lint (`pnpm lint`): PASS (0 errors; existing repository warnings only).
- Format (`pnpm format:check`): all P09 files formatted. Repository-wide check still reports only the pre-existing user-owned prompt files (`docs/prompts/p1.md`–`p4.md`) and `drizzle/meta/0001_snapshot.json`.
- Full unit suite (`pnpm test`, live tests gated off): 1,262 passed, 1 failed (the pre-existing billing F19 assertion), 5 skipped. One earlier full run showed transient failures in unrelated Discovery UI tests under parallel load; that file passes 21/21 in isolation and the rerun was clean. Two worker-backed suites failed under the documented shared pg-boss queue interference in an earlier run and passed in isolation. No P09 test failed.
- P09 focused suites: `p09-design-domain` (16), `p09-design-integration` (5: full durable Design workflow on PostgreSQL, queued prerequisites, running cancellation, manifest repair, source change during execution), `p09-design-overlay` (4), `p09-preview-stability` (3), `p09-generation-manager` (3). Existing Design suites (`design-generation`, `design-editing`, `design-canvas-ui`, `design-workspace-ui`, `design-frame-document`, `design-canvas-domain`) remain green.
- P09 opt-in live 9Router verification (`RUN_P09_LIVE_TEST=1 pnpm exec vitest run tests/unit/p09-live-generation.test.ts`): PASS. One real Design operation was executed by the real pg-boss worker against model `specenter` (4 provider attempts: manifest + screens with one bounded repair), usage records were present, and the accepted artifact persisted with validated screens, stable ids, source provenance and direction.
- Migration generation/review/apply/rerun: PASS (`drizzle/0009_shocking_martin_li.sql`; 10 migrations recorded; a second `pnpm db:migrate` applied nothing). `pnpm db:check` PASS; `node scripts/verify-db.mjs` PASS (`10 passed, 0 failed`).
- Existing data preservation: PASS by before/after counts around the migration rerun (identical: 4 users, 4 accounts, 8 projects, 25 execution operations, 26 attempts, 26 usage records, 10 migrations). The migration is additive (new tables/indexes only). Disposable P09 rows left by one failed test run were cleaned with the test-owned ownership-scoped procedure; no user projects were touched.
- Production build (`pnpm build`): PASS (server-only boundary enforced; Design server modules are server chunks only).
- Standalone worker startup (`pnpm worker`): PASS (queue `ai-operation-execute`, concurrency 2, no web-process dependency).
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded by phase instructions).
- Manual P09 UI checklist: PENDING MANUAL VERIFICATION (see `docs/backend/phases/P09.md`).

## Verification Results (P10 current)

- Typecheck (`pnpm typecheck`): PASS.
- Lint (`pnpm lint`): PASS (0 errors; existing repository warnings only).
- Format (`pnpm format:check`): all P10 files formatted. Repository-wide check still reports the pre-existing user-owned prompt files (`docs/prompts/p1.md`–`p4.md`) and `drizzle/meta/0001_snapshot.json`.
- Full unit suite (`pnpm test`, live tests gated off): 1,282 passed, 7 failed, 6 skipped (1,295 total). The failures were the known baseline `tests/unit/billing-ui.test.tsx` F19 assertion plus 6 assertions in `ai-discovery-analysis`, `feature-canvas-ui-and-prd` and `prd-document-rendering`; those three files pass in isolation under the documented parallel-load interference and no P10 test failed. The skipped tests are the opt-in live provider suites.
- P10 focused suites: `p10-build-domain` (15: adaptive phases, canonical construction, invalid phase/feature/subfeature/requirement/criterion/Design references, duplicate keys, unknown/self/duplicate dependencies, cycle detection on canonical write, oversized plans, canonical identity/cross-project/phase/reference validation), `p10-build-integration` (3: full durable Build workflow on PostgreSQL including acceptance, plan/progress/layout concurrency, versions, restoration, proposal application and honest source drift; stale Spec acceptance rejection; source change during execution), `p10-build-overlay` (5), `p10-generation-manager` (3).
- P10 opt-in live 9Router verification (`RUN_P10_LIVE_TEST=1 pnpm exec vitest run tests/unit/p10-live-generation.test.ts`): PASS. One real Build operation was executed by the real pg-boss worker against model `specenter`; the provider produced an invalid feature reference on the first attempt, the bounded repair returned a valid plan, usage records were persisted, and the accepted artifact was retrieved from PostgreSQL with valid references, dependency graph and idempotent acceptance retry.
- Migration generation/review/apply/rerun: PASS (`drizzle/0010_familiar_meggan.sql`; 11 migrations recorded; a second `pnpm db:migrate` applied nothing). `pnpm db:check` PASS; `pnpm db:migrations` recorded unchanged.
- Existing data preservation: PASS as far as the local database allows. The migration is additive (two new tables/indexes). Counts before the rerun (after one earlier P10 test run left one disposable artifact): 1 user, 5 accounts, 9 projects, 35 execution operations, 26 attempts, 26 usage records, 1 task artifact/version, 11 migrations. Disposable test-owned rows from an earlier failed run were removed with an ownership-scoped procedure (test account `p04-*@example.test`). After the rerun: 1 user, 4 accounts, 6 projects, 20 execution operations, 26 attempts, 26 usage records, 0 task artifacts/versions, 11 migrations. No user project was touched.
- Production build (`pnpm build`): PASS (server-only boundary enforced; Build server modules are server chunks only).
- Standalone worker startup (`pnpm worker`): PASS (queue `ai-operation-execute`, concurrency 2, no web-process dependency; graceful stop covered by worker integration/entry tests).
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded by phase instructions).
- Manual P10 UI checklist: PENDING MANUAL VERIFICATION (see `docs/backend/phases/P10.md`).

## Verification Results (P11 current)

- Typecheck (`pnpm typecheck`): PASS.
- Lint (`pnpm lint`): PASS (0 errors; existing repository warnings only).
- Format: all P11-owned files formatted. Repository-wide check still reports the pre-existing user-owned prompt files and `drizzle/meta/0001_snapshot.json`.
- P11 focused suites: `p11-execution-authority` (11), `p11-dispatch-reconciliation` (10, real pg-boss with an isolated queue namespace), `p11-worker-failures` (8), `p11-generation-manager` (4), `p11-reliability-config` (5) = 38. Repeated runs of the dispatch suite were stable after using database time for dispatch eligibility.
- Full unit suite run 1 (`pnpm test`): 1,319 passed, 7 failed, 6 skipped (1,332). Run 2: 1,320 passed, 6 failed, 6 skipped. Failures were the known Billing F19 baseline plus load-sensitive 10 s timeouts in `ai-discovery-analysis`, `feature-canvas-ui-and-prd` and `prd-document-rendering`; those files pass in isolation (documented parallel-load interference, same pattern reported by P10). No P11 test failed.
- Migration generation/review/apply/rerun: PASS (`drizzle/0011_material_night_nurse.sql`; applied; second `pnpm db:migrate` applied nothing). `pnpm db:check` PASS; `node scripts/verify-db.mjs` PASS (`10 passed, 0 failed`).
- Production build (`pnpm build`): PASS. Client bundle scan found no queue, worker, recovery or database internals.
- Worker startup/readiness/shutdown: PASS at process level (ready log, initial recovery cycle, SIGTERM → draining → stopped, one database close). Windows console signal delivery remains platform-dependent.
- Live 9Router through the real worker: PASS. Three provider operations (interactive Tech Stack recommendation, category retry, durable worker recommendation) each completed in one attempt with reported usage; the durable operation succeeded through the real pg-boss worker.
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded).
- Manual UI checklist: DEFERRED by user decision until after P14 (see `docs/backend/manual-verification.md`).

## Verification Results (P14 final)

- Typecheck (`pnpm typecheck`): PASS.
- Lint (`pnpm lint`): PASS (0 errors; pre-existing repository warnings only).
- Focused P14 suites: `tests/unit/p14-contact.test.ts` + `tests/unit/p14-production-config.test.ts` 25 tests PASS; existing `contact.test.tsx` PASS.
- Heavy UI suites after reliability fixes: `feature-canvas-ui-and-prd` and `prd-document-rendering` 3/3 runs each PASS; `ai-discovery-analysis` 3/3 PASS in isolation.
- Full unit suite (`pnpm test`, final tree): 1,451 passed, 0 failed, 7 skipped (1,458 total); 163 test files passed, 5 skipped (168).
- Production build (`pnpm build`): PASS.
- Production server startup against `.output/`: PASS (`/`, `/admin`, `/api/health`, `/api/ready` and a static asset all 200; security headers present; unauthenticated `/admin` shell exposes no administrative data).
- PostgreSQL (`node scripts/verify-db.mjs`): PASS (10 passed, 0 failed); `pnpm db:check` PASS; migration rerun applied nothing (14 migrations).
- Backup/restore drill (`pnpm db:drill`): PASS (27 tables, 40 foreign keys, 87 indexes and 14 migrations matched; representative data, ownership and application read path verified; drill resources removed).
- Compose static validation: PASS. Container runtime: NOT RUN (Docker daemon unavailable).
- Dependency audit (`pnpm audit --prod`): 6 findings (3 high, 2 moderate, 1 low), all documented as build-time or non-runtime-reachable; no forced upgrades.
- Client bundle secret scan: PASS (311 files; no configured server secret in client assets).
- Automated browser QA / Playwright E2E: NOT RUN (explicitly excluded by phase instructions).
- Manual P10–P14 UI checklist: PENDING MANUAL VERIFICATION.

## Remaining Limitations

- P07 uses the configured provider and pg-boss queue for Feature Generation. The original prototype helper is retained for isolated fixtures.
- Durable worker recovery is implemented in P11: execution ownership/fencing, lease heartbeat, dispatch reconciliation, orphan detection, interruption policy and an in-worker recovery coordinator. Dead-letter/redrive tooling, admin recovery UI and production hardening remain P13/P14. Provider execution is not exactly-once; local operation/usage finalization is idempotent.
- P06 commercial entitlement/quota enforcement is not implemented (UD02/UD03 unresolved); interim operational safeguards are not subscription limits. No token-to-credit conversion exists.
- Streaming transport helper and execution boundary are implemented/live-verified, but no P06 product UI consumes streaming yet; P08–P10 will add operation-specific authenticated streaming routes.
- Platform-dependent console signal delivery limited direct `pnpm worker` SIGTERM observation on Windows; graceful shutdown logic is covered by worker-handle integration and signal lifecycle unit tests.
- The user confirmed the P06 manual UI checklist and the P07, P08 and P09 manual verification. P10 and P11 browser verification remain pending as part of the deferred backlog (after P14).
- Deferred workspace artifacts still browser-local: assistant conversations/proposals (Spec/AC/Build), Design proposal metadata, and the prototype CLI simulation. They do not sync across devices; the Workspace Assistant migration owns them. Spec, AC, Design and Build documents, versions, layout, progress and freshness are canonical.
- P10 Build Generation is real and durable, but the Build workspace still needs manual browser assessment (visual/interaction quality); automated browser QA was not run.
- Build task editing, dependency editing and Board drag-and-drop have no product UI yet; the canonical server mutations are covered by automated integration tests instead. No new UI was invented.
- Build CLI integration (M22) remains deferred: no real CLI transport, credential lifecycle or authorization contract exists, and simulated CLI events cannot mutate canonical progress. Real Build Assistant generation (M14) is also not migrated.
- P09 Design Generation is real and durable, but visual quality of generated screens still requires manual browser assessment; automated browser QA was not run. Design version comparison has no existing UI and was not invented.
- Design Assistant proposal metadata remains deferred; real Assistant chat generation, new AI frame/element editing operations and full conversation persistence are not migrated (M13 not migrated).
- P08 does not migrate real Workspace Assistant generation, full assistant conversation persistence or proposal tables; existing proposal application uses canonical document mutation boundaries with deferred conversation state.
- P08 version retention is not implemented (UD05 unresolved): no pruning and no commercial history limits exist.
- Legacy browser-local Spec/AC documents and versions are preserved raw but are not uploaded to PostgreSQL and are not presented as canonical Spec/AC (UD06, P14). Legacy conversations are salvaged for read compatibility.
- Existing advanced P04 rows without P05 artifacts are preserved honestly; no fabrication or silent regression. Legacy workspace rows can continue deferred workspace saves; `features`/`tech-stack` rows without prerequisites reject later transitions until canonical flow is completed.
- Account deletion unavailable until project/billing ownership policies exist (D29); UD04 retention unresolved (provisional soft delete).
- Plan entitlements (UD03) unresolved; no server-side project-limit enforcement until P12.
- UD02 usage accounting unit, UD05 version retention, UD06 prototype migration, UD08 admin provisioning remain unresolved; UD07 default model id (`specenter`) and gateway wiring are implemented in P06, while plan-based model tiers/entitlements remain unresolved (UD03).
- Playwright E2E specs still seed legacy mock-session storage; not updated/run (excluded).
- Worker-backed integration suites were isolated in P11: `ai-worker-integration` runs on a private pg-boss queue namespace with its own enqueue port, and P11 recovery suites scope scans to their test account. Other legacy suites may still share the default queue; they remain at-least-once and are documented as such.
- P05, P06 and P07 manual verification are user-reported confirmed; P08 was user-confirmed. The P09 manual checklist is in [P09](phases/P09.md).
- P14: M21 external email delivery requires an operator-configured webhook; no real email was sent during verification. The contact rate limiter is process-local and provides no distributed guarantee.
- P14: browser-level CSP/header compatibility and visual security checks remain pending manual verification; no browser QA was performed.
- P14: production deployment, OAuth console configuration, Sentry delivery, TLS issuance, external Midtrans webhook delivery and interactive sandbox settlement remain unverified external configuration.
- P14: container runtime execution was not verified (Docker daemon unavailable); compose configuration passed static validation and the production server was verified natively.
- P14: backup destination, retention, encryption and RPO/RTO commitments are unapproved; only the local restore drill is verified.

## Manual Verification Requirements

- P05 checklist: see `docs/backend/phases/P05.md` (user-reported confirmed; not repeated here).
- P06 checklist: see `docs/backend/phases/P06.md` → “Manual Verification Checklist (P06)” (user-reported confirmed).
- P07 checklist: see `docs/backend/phases/P07.md` (user-reported confirmed).
- P08 checklist: see `docs/backend/phases/P08.md` → “Manual verification”. Summary: start `pnpm dev` and a fresh `pnpm worker` (restart any worker that predates P08); use a disposable or P07-complete project; generate Spec and check queued/running behavior and durable recovery after refresh; edit Spec and refresh; exercise version creation/comparison/restoration; generate AC from the current Spec; verify traceability; edit AC and refresh; compare/restore AC versions; modify the Spec meaningfully and check AC review behavior; open the same project in another browser with the same account; test Cancel and retry. Do not repeat P03–P07 setup checks. (User-confirmed.)
- P09 checklist: see `docs/backend/phases/P09.md` → “Manual verification” (user-confirmed; not repeated here).
- P10 checklist: see `docs/backend/phases/P10.md` → “Manual verification”. Summary: start `pnpm dev` and a fresh `pnpm worker`; open a disposable project with committed Spec, AC and applicable Design (or a non-UI project); trigger Generate Build; verify truthful status, project-specific phases/tasks, objectives/scope/verification, traceability, Map hierarchy and dependencies; refresh during generation; switch Phases/Map/Board; exercise version history and restoration; apply an existing Build proposal; export the plan; modify an upstream artifact and verify honest review behavior without losing tasks/progress/layout; open the same project in another browser; cancel/retry a separate generation; verify a non-UI project skips Design.

## Unresolved User Decisions

- UD02 (usage accounting unit): UNRESOLVED; P06 scope.
- UD03 (plan entitlements): UNRESOLVED; P12 server enforcement.
- UD04 (project deletion retention): UNRESOLVED; provisional soft delete implemented; P05 artifacts live on retained project row.
- UD06 (legacy prototype/P04 overlay migration): UNRESOLVED; legacy `specenter.mock-projects.*`, P04 overlay content and legacy Spec/AC workspace documents preserved untouched/not auto-imported. P14 deliberately implemented no automatic migration without approval.
- UD08 (admin role provisioning): UNRESOLVED; secure boundary only.
- UD05 (version retention): UNRESOLVED; no pruning or commercial version limits implemented in P08.
- UD01, UD09 unchanged.

## Key Artifacts

| Document                   | Path                                    |
| -------------------------- | --------------------------------------- |
| Repository Audit           | `docs/backend/repository-audit.md`      |
| Migration Matrix           | `docs/backend/migration-matrix.md`      |
| Architecture Baseline      | `docs/backend/architecture.md`          |
| Data Model                 | `docs/backend/data-model.md`            |
| Workflows                  | `docs/backend/workflows.md`             |
| Decisions                  | `docs/backend/decisions.md`             |
| Roadmap                    | `docs/backend/roadmap.md`               |
| Database                   | `docs/backend/database.md`              |
| Authentication             | `docs/backend/authentication.md`        |
| Projects (P04)             | `docs/backend/projects.md`              |
| Planning Persistence (P05) | `docs/backend/planning-persistence.md`  |
| AI Execution (P06)         | `docs/backend/ai-execution.md`          |
| Spec/AC Persistence (P08)  | `docs/backend/workspace-persistence.md` |
| Design Persistence (P09)   | `docs/backend/design-persistence.md`    |
| Build Persistence (P10)    | `docs/backend/build-persistence.md`     |
| Execution Recovery (P11)   | `docs/backend/execution-recovery.md`    |
| Manual Verification        | `docs/backend/manual-verification.md`   |
| Worker                     | `worker/README.md`                      |
| P06 Handoff                | `docs/backend/phases/P06.md`            |
| P07 Handoff                | `docs/backend/phases/P07.md`            |
| P08 Handoff                | `docs/backend/phases/P08.md`            |
| P09 Handoff                | `docs/backend/phases/P09.md`            |
| P10 Handoff                | `docs/backend/phases/P10.md`            |
| P11 Handoff                | `docs/backend/phases/P11.md`            |
| Progress                   | `docs/backend/progress.md`              |
| P00 Handoff                | `docs/backend/phases/P00.md`            |
| P01 Handoff                | `docs/backend/phases/P01.md`            |
| P02 Handoff                | `docs/backend/phases/P02.md`            |
| P03 Handoff                | `docs/backend/phases/P03.md`            |
| P04 Handoff                | `docs/backend/phases/P04.md`            |
| P05 Handoff                | `docs/backend/phases/P05.md`            |

## P13 Summary

- Administrator authorization is server-authoritative (`requireAdminActor`): session → canonical account → persisted `is_admin` → effective restriction, re-read per request.
- Provisioning: operator-only `pnpm admin grant|revoke|list` with audit evidence, idempotency and final-usable-administrator protection. UD08 organizational policy remains unresolved.
- Account restrictions persist in `account_restrictions` with server-time expiry, preserved history and atomic audit; they are enforced by `requireAuthenticatedAccount`, the AI access policy and the worker pre-claim check while payment notifications stay unblocked.
- Canonical read models replace fixture data for overview, users, subscriptions, transactions, AI operations, health, catalog and audit. The production default is `adminService` from `src/services/admin-client.ts`.
- Supported actions: suspend/ban/restore, payment status reconciliation, activation retry, safe queued-operation dispatch reconciliation and usage review. Subscription administration, usage correction and catalog/package edits remain unavailable pending commercial policy.
- M17/M18 production authority retired; `specenter.mock-admin.v1` preserved untouched.
- Migration `0013_strong_killraven`: `account_restrictions`, `admin_audit_events`, `worker_health`.
- Details: [administration.md](administration.md), [phases/P13.md](phases/P13.md).

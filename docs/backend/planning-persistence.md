# Specenter — Discovery & Tech Stack Persistence (P05)

P07 extends the P05 contract with durable Feature Generation, canonical
Feature Canvas and Wireframe, and the Initial PRD Handoff. P08 extends it with
canonical Spec and Acceptance Criteria documents/version history and real
durable Spec/AC generation; see [workspace-persistence.md](workspace-persistence.md)
and [P08](phases/P08.md). A successful worker result is required for production
acceptance. See [P07](phases/P07.md) for the current transaction, revision and
compatibility rules.

Implemented in P05. PostgreSQL is the authoritative store for the Discovery
draft, confirmed Discovery context, Tech Stack draft, and Feature Generation
handoff. The existing `ProjectService` operations now use authenticated server
operations instead of the browser-local overlay.

P05 manual verification: the user explicitly confirmed that all requested P05
manual verification steps succeeded. This is recorded as **user-reported manual
verification**, not an automated browser check executed by this agent. P06
builds on these canonical persistence contracts without changing their
ownership or revision rules.

## Physical schema decision

P05 retains `projects.discovery_draft` as the canonical Discovery draft and
extends the `projects` table (`src/db/schema/projects.ts`) with project-owned
artifact columns. This was chosen over introducing four one-row-per-project
artifact tables because:

- Every P05 artifact is read with the canonical project record for project
  detail, library previews, route guards, and planning screens. Project column
  storage keeps project reads as one owner-scoped query with no N+1 joins.
- P04 creation already stores the initial Discovery draft atomically in
  `projects.discovery_draft`; extending the same row preserves creation
  atomicity and avoids dual-writing or moving existing values.
- Discovery and Tech Stack completion each change artifact state together with
  `planning_stage` / `is_draft`; one row makes those transitions single
  conditional `UPDATE` statements coordinated by the parent project row.
- No artifact ownership is duplicated. Every read/mutation predicate still
  scopes by `projects.id`, `projects.owner_id`, `projects.deleted_at IS NULL`,
  `projects.lifecycle`, and the planning workflow lock.
- No cascading artifact deletion is introduced while UD04 and account deletion
  policies are unresolved.

Migration: `drizzle/0003_light_cerise.sql` (generated with `pnpm db:generate`,
applied with `pnpm db:migrate`).

### `projects` columns added by P05

| Column                       | Type      | Nullable | Default | Purpose                                             |
| ---------------------------- | --------- | -------- | ------- | --------------------------------------------------- |
| `confirmed_discovery`        | `jsonb`   | NULL     | NULL    | Validated `ConfirmedDiscoveryContextSchema`         |
| `tech_stack_draft`           | `jsonb`   | NULL     | NULL    | Validated `ProjectTechStackDraftSchema`             |
| `feature_generation_handoff` | `jsonb`   | NULL     | NULL    | Validated `FeatureGenerationHandoffSchema`          |
| `discovery_write_revision`   | `integer` | NOT NULL | `0`     | Monotonic write concurrency revision for Discovery  |
| `tech_stack_write_revision`  | `integer` | NOT NULL | `0`     | Monotonic write concurrency revision for Tech Stack |

Check constraints: `projects_discovery_write_revision_valid` and
`projects_tech_stack_write_revision_valid` require `>= 0`.

Existing P04 columns remain unchanged, including `projects.discovery_draft`
(initial and last canonical Discovery draft) and `projects.revision` (canonical
project metadata revision). Existing P03/P04 rows keep their identities,
ownership, and initial drafts; the new columns default to NULL/0 without
fabricating missing confirmed contexts or handoffs.

### Planning decision column added by R03

| Column               | Type    | Nullable | Default | Purpose                                                                                        |
| -------------------- | ------- | -------- | ------- | ---------------------------------------------------------------------------------------------- |
| `wireframe_decision` | `jsonb` | NULL     | NULL    | `WireframeDecisionSchema`: `{ status: 'included' \| 'skipped', hierarchyRevision, decidedAt }` |

A Wireframe artifact implies `included`. When no Wireframe exists, Spec
generation requires a persisted `skipped` decision whose `hierarchyRevision`
matches the current Feature Canvas; otherwise registration returns
`wireframe-decision-required`. Recording a skip decision never mutates the
canvas, its write revision or `hierarchyRevision`; it advances only the project
metadata revision. Migration: `drizzle/0016_typical_black_cat.sql`.

### Runtime-validated JSONB

Drizzle `$type` annotations are not runtime validation. All stored JSONB values
are parsed with their Zod schema on canonical read (`src/server/projects/records.ts`)
and on artifact mutation:

- `DiscoveryDraftSchema` / `ConfirmedDiscoveryContextSchema` (`src/schemas/discovery.ts`)
- `ProjectTechStackDraftSchema` / `FeatureGenerationHandoffSchema` (`src/schemas/tech-stack.ts`)

Corrupted persisted JSON is reported as an unavailable operation (`getProject`
/ `listProjects` failure), never silently replaced with empty drafts, fixtures,
or localStorage values.

## Repository ownership and authorization

- Every P05 server operation resolves the caller through
  `requireAuthenticatedAccount(request?)` (`src/server/auth/request-account.ts`),
  using the Better Auth session cookie and application account `accounts.id`.
- Transport inputs (`SaveDiscoveryDraftInputSchema`,
  `CompleteDiscoveryInputSchema`, `SaveTechStackDraftInputSchema`,
  `CompleteTechStackInputSchema` in `src/schemas/project.ts`) are strict
  operation-specific Zod schemas. They reject `ownerId`, lifecycle,
  planning-stage, timestamp, and server-managed revision mass assignment.
- Every query and conditional update includes `id = projectId`,
  `owner_id = authenticated account`, and `deleted_at IS NULL`. Foreign-owned,
  missing, and deleted projects are indistinguishable (`not-found`). Archived
  projects return `archived`; a `workspace` project returns `planning-locked`
  for initial planning writes. Administrative status does not bypass ownership.
- Nested `projectId` values inside the Discovery/Stack/handoff payloads are
  validated against the authorized project. Answer, option, category, custom
  technology, and static technology references are validated server-side.
- Sensitive artifact content is not logged; operational failures log only safe
  error context.

## Server boundary and transport

- Orchestration: `saveDiscoveryDraft`, `completeDiscovery`,
  `saveTechStackDraft`, `completeTechStackAndGenerateFeatures` in
  `src/server/project-lifecycle.ts`.
- Persistence and transaction logic: `src/server/projects/planning-store.ts`
  (`saveDiscoveryDraftRow`, `completeDiscoveryRow`, `saveTechStackDraftRow`,
  `completeTechStackAndGenerateFeaturesRow`). Each operation runs in a Drizzle
  transaction with `SELECT ... FOR UPDATE` on the owner-scoped project row,
  validates the current persisted state, and applies one conditional `UPDATE`
  that also re-asserts owner, deletion, lifecycle, planning-stage, metadata
  revision, and write-revision predicates.
- Source-chain validation for later transitional transitions:
  `hasCompletePlanningSourceChain` in `src/server/projects/planning-source.ts`.
- Read mapping and previews: `src/server/projects/records.ts`
  (`toProjectRecord`, `parseStored*`).
- Server functions: `saveDiscoveryDraftFn`, `completeDiscoveryFn`,
  `saveTechStackDraftFn`, `completeTechStackAndGenerateFeaturesFn` in
  `src/services/project-functions.ts` (TanStack Start `createServerFn` with
  dynamic server-only imports).
- Client adapter: `serverProjectService` in `src/services/project-client.ts`
  calls those server functions. `runTransitionalWorkspaceMutation` remains only
  for P07–P10 deferred workspace methods and is not used by P05 methods.

## Revision strategy

P05 separates three revision concepts:

1. **Content revisions** (`src/schemas/tech-stack.ts`):
   - `computeDiscoveryRevision(confirmedDiscovery)` — deterministic digest of
     confirmed `ideaText`, `categoryKey`, and item `questionId` +
     `displayValue` (`disc_*`). Independent of timestamps and project renames.
   - `computeStackRevision({ categories, selections, customTechnologies })` —
     deterministic digest of category/technology selections and custom
     technology names/context (`stk_*`).
     These identify source context for downstream invalidation and handoff
     dependencies. They are not security credentials and are recomputed by the
     server from canonical data.
2. **Artifact write revisions** (`projects.discovery_write_revision`,
   `projects.tech_stack_write_revision`): monotonic integers that detect stale
   writes even when content digests are unchanged (navigation state, answer
   metadata, recommendation confirmation, compatibility state, or timestamps).
   Discovery draft + confirmed context share one boundary; Tech Stack draft +
   Feature Generation handoff share one boundary.
3. **Project metadata revision** (`projects.revision`): canonical metadata
   concurrency for rename/archive/restore/delete and planning-stage changes.
   P05 requests carry both `expectedRevision` (metadata snapshot) and
   `expectedWriteRevision` (artifact snapshot). An accepted P05 operation that
   changes project metadata (`name`, `description`, `planning_stage`,
   `is_draft`) increments `revision` atomically in the same update. Draft saves
   that do not change metadata leave `revision` unchanged but still increment
   the artifact write revision and update `updated_at`.

## Discovery persistence

### Draft saving

`saveDiscoveryDraft` (`SaveDiscoveryDraftInputSchema`):

- Validates `DiscoveryDraftSchema` plus generous input bounds
  (`DiscoveryDraftInputSchema`), then validates question/answer references in
  `validateDiscoveryDraftContent` (`src/features/discovery/domain/discovery-validation.ts`):
  duplicate question ids (including baseline collisions), duplicate option
  ids, mismatched `answer.questionId`, unknown option references, and
  single-choice cardinality are rejected. Historical/orphaned legacy answers
  are preserved but do not enter the confirmed context.
- Persists all Discovery draft fields (`ideaText`, `categoryKey`,
  `inferredName`, `analysisSummary`, `currentQuestionIndex`, `currentSection`,
  `sequenceVersion` (2 legacy or 3 phase-indexed), `phase`, `viewMode`,
  `questions`, `answers`, `resolvedConflictIds`, `followUpGeneration`,
  `followUpSourceFingerprint`, `followUpDecision`, and server-normalized
  `updatedAt`). All six question types and all `DiscoveryAnswer` fields
  (`selectedIds`, `otherSelected`, `otherText`, `customItems`, `freeText`,
  `uncertain`, `optionalDeclined`, `provenance`, `recommendationConfirmed`) are
  preserved without conversion.
- Preserves allowed optional metadata updates (`name`, `description`)
  atomically with draft persistence. `planningStage` is server-controlled and
  cannot be assigned by the client; draft saves never regress later stages.
- Checks lifecycle, `workspace` lock, expected metadata revision, and expected
  Discovery write revision before writing; successful writes increment
  `discovery_write_revision`.

### Completion

`completeDiscovery` (`CompleteDiscoveryInputSchema` accepts `draft`, never a
client-built confirmed context):

- Applies the existing review completion rules: every required question must
  satisfy `canAdvanceQuestion`, and every detected idea/answer conflict must be
  present in `resolvedConflictIds`. Optional/declined/uncertain answers,
  custom answers, exclusive options, and recommendation provenance are
  preserved; an unconfirmed recommendation is not rewritten to a confirmed
  requirement.
- Builds the canonical `ConfirmedDiscoveryContext` on the server from the
  authorized project (`projectId`, current `projectName`), the validated draft,
  contextual baseline questions (`buildContextualDefaultQuestions`), and
  server timestamp using `buildConfirmedDiscoveryContext`.
- Atomically persists the review-mode draft, confirmed context, increments
  `discovery_write_revision`, and sets the planning stage.
- Reconfirmation/invalidation semantics:
  - Identical or navigation-only reconfirmation (same `computeDiscoveryRevision`)
    preserves a valid Tech Stack draft, Feature Generation handoff, and
    `features` stage; the canonical confirmed context/project name is refreshed
    and the handoff's embedded canonical source copies are refreshed.
  - Changed requirements keep the existing Tech Stack draft as a stale draft
    (matching the existing "Requirements changed" refresh flow), clear the
    now-outdated Feature Generation handoff, bump
    `tech_stack_write_revision` when the handoff changed, and move the project
    to `tech-stack` (regressing from `features` only when requirements changed).
  - No previous confirmation is treated as initial confirmation (`tech-stack`).

### Discovery lifecycle (R01)

Discovery has two phases. The six basic questions are available locally with
zero provider requests. Once the final basic answer is persisted, one
`discovery.generate-follow-up-questions` batch is requested (0–6 follow-ups).
`followUpGeneration` stores the pending/recoverable operation identity,
`followUpSourceFingerprint` binds the batch to the basic context it was built
from, and `followUpDecision` records an explicit user decision when follow-ups
could not be prepared. The retired `discovery.generate-adaptive-questions`
identifier is never invoked; historical operation rows remain readable.

Meaningful-source revision rule: `computeDiscoveryRevision(confirmed)` hashes
only `ideaText`, `categoryKey`, and confirmed item `questionId` +
`displayValue` (including answers to follow-up questions once confirmed). It
ignores question text, answer metadata, current index/section, view mode,
timestamps, and follow-up bookkeeping (`followUpGeneration`,
`followUpSourceFingerprint`, `followUpDecision`). Navigation, phase changes and
equivalent autosaves therefore never invalidate downstream Tech Stack, Scope or
Spec sources; changed confirmed requirements do.

## Tech Stack persistence

### Draft saving

`saveTechStackDraft` (`SaveTechStackDraftInputSchema`):

- Requires a persisted confirmed Discovery context; otherwise fails with
  `invalid-transition`.
- Validates in `validateTechStackDraftForSave`
  (`src/features/tech-stack/domain/stack-validation.ts`):
  - `projectId` matches the authorized project.
  - `discoveryRevision` matches the canonical confirmed context revision.
  - Categories are non-empty and unique; selection category references are
    valid and non-duplicated; selected static technologies exist in the
    static `CATALOG_TECHNOLOGIES` catalog in the matching category; custom
    technologies resolve by key/id/category and are marked custom.
  - Optional recommendation baseline references the current Discovery revision
    and internally valid categories/items. Static catalog data is not stored.
  - `stackRevision` equals the server-recomputed `computeStackRevision`.
  - `compatibility.stackRevision` equals the current `stackRevision`, so a
    stale compatibility result is rejected rather than accepted.
- Persists the complete draft including categories (including custom), baseline,
  selections/rationale/custom context, custom technologies, compatibility
  status/issues, and source `discoveryRevision`; stamps `updatedAt` on the
  server.
- Saves that alter accepted stack content invalidate a no-longer-consistent
  Feature Generation handoff and return the project to `tech-stack`; same-stack
  writes preserve consistent handoff/features state. Saves never accept client
  `planningStage`.

### Completion and Feature Generation handoff

`completeTechStackAndGenerateFeatures` (`CompleteTechStackInputSchema`):

- Requires the current confirmed Discovery context and persisted canonical
  source revision.
- Validates required-category completion with `findMissingRequiredCategoryIds`,
  the Tech Stack draft rules above, and compatibility:
  `evaluateStackCompatibility` is recomputed server-side from the exact accepted
  stack; `conflict` is rejected, and the submitted compatibility status must
  match the deterministic result. `unverified` (custom technologies) and
  legitimate manual stacks remain valid; `conflict`, `unverified`, and
  `not-checked` are never silently converted to `compatible`.
- Validates the `FeatureGenerationHandoff` with
  `validateFeatureGenerationHandoff`:
  - `projectId`, `projectName`, `discoveryRevision`, and `stackRevision` match
    the authorized project/canonical sources.
  - Embedded `confirmedDiscovery`, `categories`, `selections`, and
    `customTechnologies` match canonical persisted values (server persists a
    rebuilt canonical copy rather than trusting arbitrary client copies).
  - `seedNodes` satisfy the schema, `validateHierarchy` (one project root,
    parent-kind rules, no cycles, unique ids), and
    `validateFeatureDecomposition` (features have meaningful subfeatures;
    existing `project`, `module`, `feature`, `subfeature` kinds only).
- Atomically writes the accepted stack draft, canonical handoff, increments
  `tech_stack_write_revision`, sets `planning_stage = 'features'` and
  `is_draft = true`, and updates metadata `revision` when metadata changed.
- `operationId` retries: if the currently persisted handoff has the same
  `operationId` and semantically identical canonical handoff + accepted stack
  while the project is at `features`, the operation returns the existing
  committed state without writing again (idempotent retry with old revisions).
  Reusing the same `operationId` with different content returns `conflict`.
- Prototype generation only: P05 does not call an AI provider. The handoff is
  produced by existing deterministic prototype code (`mockTechStackService` /
  `buildFeatureSeedNodes` / feature decomposition) and validated/persisted by
  the server.

### Scope generation and canvas fencing (R02)

Feature/Scope generation is a durable `tech-stack.generate-features` worker
operation registered through `startFeatureGenerationForAccount`
(`src/server/ai/durable-operations.ts`):

- **Eligibility:** confirmed Discovery, accepted Tech Stack, and either the
  `tech-stack` stage (no canvas fence) or a `features` project with any
  existing canvas (regeneration; `expectedCanvasWriteRevision` is captured).
  A `features` project without a canvas is rejected.
- **Idempotent identity:** the operation id is derived from the source
  fingerprint plus terminal retry epoch via `resolveIdempotentOperationId`.
  Repeated clicks, remounts, multiple tabs and interrupted enqueues converge on
  one execution. `isAcceptedFeatureCanvasCurrent` short-circuits a re-click
  when the accepted canvas already matches current Discovery/Tech Stack
  revisions (artifact reuse, zero provider calls).
- **Immediate workspace:** the UI navigates to the Scope workspace before
  acceptance; the Features Map and Wireframe render their own skeletons and
  independent inline errors while the operation runs.
- **Acceptance fencing:** `completeTechStackAndGenerateFeaturesRow` fences on
  the captured canvas write revision only when the project is actually at
  `features`; a stale canvas is rejected. Accepted canvases are replaced via
  `rebuildFeatureCanvas`, preserving the stable root id and explicit Scope
  exclusions. Layout/viewport writes advance `writeRevision`/`layoutRevision`
  only, never `hierarchyRevision`.
- **Refresh/recovery:** active or succeeded-but-unaccepted operations recover
  the existing operation or stored result with zero provider calls; a terminal
  failure is surfaced without silently starting another provider request.

## Atomic workflow and later transitions

- Discovery completion persists draft + confirmed context + stage change in one
  transaction; Tech Stack completion persists stack + handoff + stage change in
  one transaction. Any validation, revision, lifecycle, or write failure rolls
  back completely and leaves the planning stage unchanged.
- `ProjectWorkspaceTransitionSchema` no longer contains the four removed P05
  transition discriminators (`discovery-draft`, `discovery-completed`,
  `tech-stack-draft`, `tech-stack-completed`). Those paths reject as invalid;
  there is no compatibility endpoint that bypasses artifact validation.
- Remaining transitional operations (`feature-canvas-saved`,
  `planning-step-saved`, `spec-handoff-committed`, `prd-workspace-saved`,
  `workspace-saved`) stay for P07–P10:
  - `feature-canvas-saved`, `planning-step-saved`, and
    `spec-handoff-committed` require active `features` stage and a complete,
    consistent P05 source chain (`hasCompletePlanningSourceChain`: confirmed
    Discovery + stack draft + handoff with matching content revisions/copies).
  - `prd-workspace-saved` requires the project to already be in `workspace`
    stage (legacy P04 workspace rows can continue deferred workspace saves; a
    non-workspace row cannot jump to `workspace`). `spec-handoff-committed` is
    the only remaining path that moves a project into `workspace`, and it
    requires the persisted P05 chain.
  - `workspace-saved` keeps its existing narrow behavior (active project,
    optional `expectedUpdatedAt`), without advancing planning stage.
  - Feature Canvas/Wireframe, Spec/AC, Design and Build are canonical; these
    legacy transitions do not validate browser-local drafts. Spec/AC/Design/
    Build generation results are accepted only through their server-authoritative
    acceptance transactions.

## Client integration and autosave sequencing

- Discovery (`src/features/discovery/discovery-page.tsx`) and Tech Stack
  (`src/features/tech-stack/tech-stack-page.tsx`) initialize from the canonical
  project representation and track `projectRevisionRef` plus the artifact write
  revision ref from the last accepted server response.
- P05 requests send `expectedRevision` and `expectedWriteRevision` from the
  edited snapshot; the client adapter requires both revisions for the real
  server path and throws before calling the server if missing.
- Discovery serializes saves through a promise chain and prevents background
  saves from racing a confirmation; Tech Stack drains a coalescing save queue
  where each next save uses the write revision returned by the previous
  accepted save. Completion waits for pending saves and submits the latest
  snapshot atomically.
- Discovery navigation, phase changes and equivalent autosaves persist without
  advancing the source write revision. The follow-up batch operation identity
  is persisted before the provider request so a refresh can recover the
  existing operation instead of starting another one.
- Failed/stale saves retain local input and surface the existing error/retry
  banner; the client never fetches a fresh revision to silently retry a stale
  payload. Query cache updates guard against out-of-order responses using
  server `updatedAt` and revisions (`shouldReplaceCachedProject` in
  `src/features/projects/hooks/use-projects.ts`). Account switching/sign-out
  clears account-scoped query caches.

## Canonical read model and previews

`CanonicalProjectRecordSchema` and `toProjectRecord` expose:

- `discoveryDraft`, `confirmedDiscovery`, `techStackDraft`,
  `featureGenerationHandoff`
- `discoveryWriteRevision`, `techStackWriteRevision`
- derived canonical `mainPreview`: Idea Brief (unstored initial draft),
  Discovery Brief (saved Discovery draft), Confirmed discovery scope,
  Tech Stack Brief, Feature Seed (handoff), and existing Spec/PRD preview for
  `workspace`.
- `projects.revision` remains metadata revision.

## Overlay compatibility and legacy data

`src/services/project-artifacts.ts` keeps the storage key
`specenter.project-artifacts.v1` for deferred P07–P10 artifacts only.

- Retired P05 fields (`discoveryDraft`, `confirmedDiscovery`, `techStackDraft`,
  `featureGenerationHandoff`) are no longer in the active overlay schema,
  extraction, or merge; canonical server P05 fields always win.
- Legacy v1 decoding ignores retired fields and parses active deferred fields
  individually when a whole-entry parse fails, so one malformed deferred field
  or owner/project entry does not discard unrelated valid entries. Account and
  project scoping are preserved.
- `writeProjectArtifactOverlay` replaces only active deferred fields and
  preserves legacy raw retired keys (and unrelated raw keys) on disk instead of
  deleting un-migrated user work. `extractArtifactOverlay` never includes the
  retired P05 fields, so later transitional mutations cannot write them back.
- Old discovery/tech-stack previews in a legacy overlay cannot override
  canonical previews; deferred previews apply only for `features`/`workspace`
  stages when a valid deferred artifact is present.
- Existing `specenter.mock-projects.v1` / `.v2` prototype data is not read,
  imported, migrated, or deleted (UD06 unresolved). Browser-local P04 overlay
  content is not automatically uploaded to PostgreSQL; no migration policy has
  been approved.
- Advanced legacy P04 rows (`tech-stack` without confirmed context, `features`
  without stack/handoff, `workspace` with legacy local artifacts) are preserved
  and displayed honestly: no missing context/handoff is fabricated, no stage is
  silently regressed, workspace deferred saves remain available for legacy
  workspace rows, and later transitions requiring the P05 source chain reject
  until the canonical workflow is completed.

## P06 AI integration boundary

P06 replaces prototype AI generation for Discovery and Tech Stack
recommendations without changing P05 artifact authority:

- AI handlers read canonical context through `resolveAuthorizedAiProject()`
  (`src/server/ai/context.ts`), validate transient input snapshots, and
  re-check Discovery/Tech Stack/project source revisions after provider
  execution. Stale results fail with `stale` and are not returned as success.
- Validated AI results are returned to runtime service adapters; they are never
  written directly to `projects.discovery_draft`, `confirmed_discovery`,
  `tech_stack_draft`, or `feature_generation_handoff`. The existing client
  flows persist accepted results only through P05
  `saveDiscoveryDraft`/`completeDiscovery`/`saveTechStackDraft`/
  `completeTechStackAndGenerateFeatures` with `expectedRevision` and
  `expectedWriteRevision` preconditions.
- Discovery adaptive question generation preserves existing answered question
  definitions/ids, rejects duplicate/colliding ids, and does not insert
  questions into a newer Discovery state when cancelled/stale.
- Recommend-all preserves manual/confirmed answers and applies a validated
  batch atomically; follow-up recommendations are validated against their
  follow-up question definitions.
- Tech Stack recommendations use the canonical confirmed Discovery revision and
  static catalog; category retry returns one category item and leaves unrelated
  accepted selections untouched. Deterministic compatibility evaluation remains
  authoritative; AI output cannot mark conflicts compatible.
- Durable worker executable input stores only server-computed revision fields
  (`execution_operations.executable_input`); canonical context is reloaded from
  PostgreSQL by the worker and revalidated before/after execution.
- Feature Generation (`generateFeatures`) remains the explicit prototype
  handoff builder until P07; P05 handoff validation and persistence are
  unchanged.

## Verification commands

```bash
pnpm db:generate                 # reviewed drizzle/0003_light_cerise.sql
pnpm db:migrate
pnpm db:migrate                  # rerun applies nothing
pnpm db:check
node scripts/verify-db.mjs
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
pnpm exec vitest run \
  tests/unit/planning-artifacts-integration.test.ts \
  tests/unit/project-workspace-compatibility-integration.test.tsx \
  tests/unit/project-service-adapter.test.tsx \
  tests/unit/project-persistence-integration.test.ts \
  tests/unit/project-validation.test.ts
```

Real PostgreSQL integration tests create isolated test-owned Better Auth
users/accounts/projects and clean them up in `afterAll`
(`tests/unit/project-integration-helpers.ts`).

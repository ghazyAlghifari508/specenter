# Specenter — Build Generation and Workspace Persistence (P10)

P10 replaces the prototype Build generation pipeline and browser-local Build
workspace authority with real 9Router generation through the existing durable
worker, canonical PostgreSQL Build plan/progress/layout state, immutable version
history, server-authoritative acceptance and narrow revision-checked mutations.
The user-facing product name is **Build**; internal Task terminology is kept in
existing schemas, types and paths.

## Canonical storage

Schema: `src/db/schema/build.ts` (registered in `src/db/schema/index.ts`).
Migration: `drizzle/0010_familiar_meggan.sql`.

| Table            | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `task_artifacts` | One current Build plan per project: plan content (`tasks`, `phases`, `next_display_number`, `plan_revision`), implementation progress (status lives on each task, `progress_revision`), layout (`positions`, `viewport`, `viewport_initialized`, `active_view`, `selected_task_id`), captured `source_references`, an optional review acknowledgment, and three independent integer write revisions (`plan_write_revision`, `progress_write_revision`, `layout_revision`). |
| `task_versions`  | Immutable plan snapshots: per-artifact `sequence`, `plan_revision`, `tasks`, `phases`, `positions`, historical `source_references`, `source` (`generated`, `manual`, `ai-assisted`, `restored`), `title`, `operation_id`, `proposal_id`, `restored_from_version_id`, `created_at`.                                                                                                                                                                                         |

Build rulings:

- Content, progress and layout share one row but have separate write
  revisions. A status change or a viewport change never advances
  `plan_write_revision`; a plan edit never overwrites newer progress; a layout
  write never rewrites tasks or progress.
- A progress mutation writes the merged task rows from the locked current
  artifact (never a client-supplied task array) and advances only
  `progress_write_revision`/`progress_revision`/board ordering.
- A layout mutation writes only layout columns and advances only
  `layout_revision`. It creates no version, performs no AI call, records no
  usage and does not bump the project metadata revision.
- A plan mutation is computed server-side from the locked current state by the
  existing pure domain commands (`updateTask`, `addTask`, `deleteTask`,
  `duplicateTask`, `splitTask`, `setTaskPrerequisites`, `acknowledgeTaskReview`)
  and advances only `plan_write_revision` (plus progress/layout revisions when
  task membership changes).
- Current state and history are separate rows. Autosave never writes versions;
  version insertion never rewrites the current artifact implicitly.
- Every row belongs to one project (`project_id -> projects.id`,
  `ON DELETE restrict` while UD04/UD05/UD06 are unresolved).
  `task_versions.artifact_id` prevents cross-artifact attachment.
- `ux_task_versions_operation_id` (partial unique) guarantees one accepted
  generated version per durable operation;
  `ux_task_versions_artifact_proposal` guarantees one applied checkpoint per
  Assistant proposal.
- Conversations, unaccepted proposals and the prototype CLI simulation are not
  columns here: they remain deferred browser metadata (see "Overlay retirement").

## Projection

`src/server/projects/workspace-records.ts` composes canonical Build into the
existing project contract:

- `taskWorkspaceState` (`TaskWorkspaceState`): canonical tasks/phases,
  board order, layout, revision preconditions, source fingerprint and
  immutable history projected as `TaskVersion[]`.
- `taskGraphPreview` derived from the canonical phases (library card only).
- `downstreamArtifactStatus.tasksNeedsReview` (derived) and
  `lastTasksSyncedAcRevision` (captured AC revision).
- Deferred Build conversations/proposals/CLI state are merged by the client
  overlay (`composeTaskWorkspaceDeferred`); the server never reads
  LocalStorage.

Library list responses load only phase metadata for the preview; they never
load tasks or version history.

## Revision model

| Concept           | Field                                                      | Meaning                                                       |
| ----------------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| Plan identity     | `task_artifacts.plan_revision`                             | Domain plan revision used by proposals/history                |
| Plan write        | `task_artifacts.plan_write_revision`                       | Monotonic integer; every plan mutation requires the value     |
| Progress identity | `task_artifacts.progress_revision`                         | Implementation progress revision                              |
| Progress write    | `task_artifacts.progress_write_revision`                   | Monotonic integer; every progress mutation requires the value |
| Layout write      | `task_artifacts.layout_revision`                           | Monotonic integer; independent of content/progress            |
| Version identity  | `task_versions.id` + `sequence`                            | Immutable snapshot identity and deterministic ordering        |
| Source provenance | `source_references` (`ProjectBuildSourceReferencesSchema`) | Exact Spec/AC/Feature/Stack/Design revisions at capture       |

`updatedAt` is never the concurrency guard. Stale writes return an explicit
`stale` conflict; last-write-wins is never applied to canonical Build state.

## Durable Build generation

- Operation type: `build.generate-plan` (`src/schemas/ai.ts`).
- Registration: `startBuildGenerationForAccount` /
  `startBuildGenerationOperation` (`src/server/ai/build-operations.ts`), using
  `registerAndEnqueueDurableOperation` and the existing
  `ai-operation-execute` queue with `{ operationId }` payloads.
- Authorization: `resolveAuthorizedWorkspaceProject` enforces authenticated
  ownership, active lifecycle, non-deletion and the completed-planning stage.
- Canonical sources (`resolveBuildGenerationSource` in
  `src/server/ai/build-generation.ts`): committed Spec (`prd_documents`),
  committed AC (`ac_documents`), Feature Canvas (`projects.feature_canvas_state`),
  accepted Tech Stack (`projects.tech_stack_draft`) and, for UI-bearing
  projects, the committed Design artifact and its source provenance. Browser
  project snapshots are never accepted as authority.
- Preconditions mirror the existing product rules:
  - committed Spec and AC are required;
  - AC validity and full feature coverage are enforced (`validateAcceptanceCriterion`,
    `computeCoverage`), matching `checkTaskGenerationPreconditions`;
  - stale AC (source meaningful Spec revision differs and has not been
    acknowledged) is rejected;
  - for UI-bearing projects (`resolveDesignApplicability === 'applicable'`) a
    committed, non-stale Design is required; non-UI projects skip Design;
  - an existing Build artifact is a `conflict` (no regenerate-all workflow).
- Executable input: `BuildGenerationExecutableInputSchema` stores only
  server-computed revisions plus an optional bounded instruction and, for a
  retry, the operation and features it continues. It contains
  no prompt, provider setting, project copy or generated task.
- Worker dispatch: `prepareBuildGeneration` in
  `src/server/ai/worker-handler.ts` revalidates ownership/access, the canonical
  source chain, executable preconditions and the absence of an artifact before
  claiming. A source that changes while the plan is generated is found by
  acceptance, which compares every captured revision and rejects a stale plan.
- Trusted prompt: `BUILD_GENERATION_SYSTEM_PROMPT`; project material is
  serialized inside `<project_data>` and `<feature_data>` as untrusted data.
  Every request holds the Spec sections about the whole project; sections about one
  feature or its area are sent only with that feature (`specSections`). Design
  contributes the name and purpose of the feature's screens.
- Prompt material is bounded. Whatever does not fit is counted per kind and logged as
  `Build prompt material shortened`, without its content (`takeForPrompt`).

### Hierarchy and generation units

The confirmed Scope is the only source of the plan's hierarchy.
`resolveBuildScope` (`provisional-plan.ts`) reads areas, features and subfeatures
from the Feature Canvas; an area with features becomes one phase. The hierarchy is
published before the first provider call and is never part of a model response.

One canonical feature is one unit: one structured call that returns only tasks.
Two units run at a time. A unit is `queued`, `generating`, `ready`, `failed` or
`cancelled`, settles independently, and is published only when every subfeature (or
the feature itself, when it has none) has a valid task.

`planFeatureTasks` (`feature-tasks.ts`) validates each task on its own. A task whose
parent is missing, unknown, in another feature, an area or the project is rejected
and reported to the next attempt; valid neighbours are kept. A title is never used to
guess a parent. Unknown requirement, criterion, screen and dependency ids are removed
from the task and counted in the log. A dependency that closes a cycle is rejected.

Task ids are derived from the feature id and the task key, so a repeated response or
a retry cannot create a second copy of a task.

### Drafts, retry and cancellation

- Progress is stored in `execution_operations.progress.build` with the feature
  hierarchy revision it belongs to. It is a draft and never an artifact.
- A failed or cancelled operation keeps its draft. Recovery returns it as
  `partialOperationId`; reading it starts no generation.
- A retry names the retained operation and its unfinished features
  (`BuildFeatureRetrySchema`). The server loads the draft by owner, project and
  source revisions, refuses finished features, and generates only the requested ones.
  A second request while the retry is active joins it.
- The plan can be accepted only when every feature is ready.
- Status, selection, view and viewport changes on an unsaved plan are kept in
  `sessionStorage` (`specenter:build-draft-changes:*`). They are written through the
  ordinary progress and layout mutations right after acceptance, before the saved
  plan is shown. The view a draft is shown in is recorded even without a change,
  because a new artifact starts in Phases and would replace the open canvas.
- `ArtifactRouteGuard` looks up a generation once before it leaves an address whose
  artifact is not committed, so a reload keeps the Build address.

### Assistant plan contract

`BuildModelPlanSchema` (`model-plan.ts`) and `validateAndBuildBuildPlan`
(`build-plan.ts`) are the contract of Workspace Assistant revisions of a whole plan:
unique phase and task keys, declared phases, existing feature, subfeature,
requirement, criterion and screen references, and a valid dependency graph.

`validateCanonicalBuildTasks` re-checks a canonical plan after every mutation:
identity/display uniqueness, phase membership, all references, cross-project
tasks and the complete dependency graph (reusing `collectDependencyIssues`).

### Limits

`AI_OPERATION_LIMITS['build.generate-plan']` and the domain contracts define:

| Limit                            | Value                                           |
| -------------------------------- | ----------------------------------------------- |
| Operation deadline               | 420 s                                           |
| Deadline per attempt             | 120 s                                           |
| Output tokens per feature        | 12,000                                          |
| Provider attempts per feature    | 3                                               |
| Repeated attempts per plan       | 16                                              |
| Features generated at a time     | 2                                               |
| Queue expiration                 | 480 s (`AI_OPERATION_QUEUE_EXPIRATION_SECONDS`) |
| Maximum model phases             | 24                                              |
| Maximum model tasks              | 200                                             |
| Maximum dependencies per task    | 8                                               |
| Maximum references per kind      | 40                                              |
| Maximum scope/verification items | 12 per task                                     |
| Maximum canonical tasks/phases   | 200 / 24                                        |
| Maximum artifact size            | 2 MB serialized                                 |

There is one coordinated attempt budget: AI SDK retries are disabled and
pg-boss retries are disabled, so repair attempts cannot multiply into an
unbounded chain. After two consecutive features fail on the provider, the remaining
features are not tried. A Scope with more subfeatures than one plan can hold is an
explicit failure, never a silently truncated plan.

## Dependency graph integrity

The canonical graph is validated after generation and after every mutation.
Edges are stored once (`prerequisiteTaskIds` on the dependent task), and the
existing `collectDependencyIssues` checks duplicate identities, self
dependencies, duplicate edges, missing prerequisites, cross-project tasks and
cycles. Valid dependencies across phases are preserved; independent tasks stay
independent. Invalid graphs are rejected with an actionable error, never
repaired by silently deleting edges.

## Server-authoritative acceptance

`acceptBuildGenerationRow` (`src/server/projects/build-store.ts`) runs one
owner-scoped transaction:

1. Lock the owned project; require active lifecycle and `workspace` stage.
2. Load the operation by id, owner, project, type `build.generate-plan`,
   worker mode and `succeeded`.
3. Parse the stored `AiOperationResultPayloadSchema` result; a browser plan is
   never accepted.
4. Lock in the established order **project → Spec → AC → Design where
   applicable → Build artifact**.
5. Reject if an artifact exists without an accepted version for this operation
   (`conflict`). Duplicate acceptance returns current state, preserving later
   edits, progress, layout and history.
6. Verify the executable input and the result's source references against
   current canonical Spec, AC, Feature Canvas, Tech Stack and applicable Design.
7. Validate phases/tasks, references, display numbers, dependencies and bounds,
   and reject a task that is not attached to one valid parent of the Scope.
8. Insert the artifact (write revisions 1/1/1, deterministic map layout,
   initial board order) and the initial immutable generated version atomically.
9. Advance the project metadata revision and commit.

Acceptance retries reuse the stored successful result: no provider call and no
usage record. A persistence failure rolls back the whole transaction.

## Canonical Build workspace mutations

Transport: `src/schemas/build.ts` → `src/services/project-functions.ts` →
`src/server/projects/workspace-operations.ts` → `build-store.ts`.

- `mutateBuildPlanRow` supports `update-task`, `add-task`, `remove-task`,
  `duplicate-task`, `split-task`, `set-dependencies` and `acknowledge-review`
  with `expectedPlanWriteRevision`. Task removal cleans dependencies, board
  entries and map positions; added tasks receive valid identities, initial
  status, board placement and deterministic map positions.
- `mutateBuildProgressRow` supports `set-status` (manual provenance, server
  timestamp; completing a task before its prerequisites is a conflict unless
  `acknowledgeWarning` is set) and `reorder-board` with
  `expectedProgressWriteRevision`. Board entries must reference canonical tasks
  in their actual status column; missing tasks are appended deterministically.
- `saveBuildLayoutRow` accepts positions, viewport, viewport initialization,
  active view and selection with `expectedLayoutRevision`; coordinates and zoom
  are finite and bounded.
- Server-controlled and never assignable by the browser: ownership, artifact
  identity, accepted operation identity, source provenance, timestamps, version
  history, generation state, progress-event provenance and revision counters.

The Task workspace page persists through these mutations. Deferred-only
metadata (conversations, unaccepted proposals, CLI simulation) is written to
the browser overlay; simulated CLI progress can never be promoted to canonical
progress with fabricated trusted provenance.

## Version history and restoration

- The initial generated version is created at acceptance, keyed by
  `operation_id`. Manual/AI-assisted checkpoints and proposal applications
  insert immutable versions. Ordinary saves and layout updates do not.
- Proposal application (`applyBuildProposalRow`) checks the base plan revision
  and source fingerprint, canonicalizes proposed tasks (server identities,
  preserved progress for existing tasks, `To do` for new tasks), validates the
  complete resulting plan and is idempotent per proposal id.
- Restoration (`restoreBuildVersionRow`) uses the documented prototype
  semantics in `restoreTaskVersion`: a task whose scope is unchanged keeps
  newer implementation progress; a changed task resets to `To do` with review
  required; map positions are reconciled by stable task id; the current plan is
  archived first and a `restored` version with `restored_from_version_id` is
  inserted. Historical rows are never mutated.
- Historical versions keep their own source references; restoring an old plan
  never relabels it synchronized with newer upstream artifacts.
- Retrieval is owner-scoped (`listBuildVersionsFn`, `getBuildVersionFn`, plus
  composed history in the workspace detail).
- Retention: UD05 remains unresolved. No pruning or version cap is
  implemented.

## Source freshness and downstream consistency

`deriveBuildNeedsReview` compares the artifact's captured source fingerprint
(Spec document revision, AC revision, feature hierarchy revision, Tech Stack
revision, applicable Design version) with current canonical state.
`tasksNeedsReview` is true while they differ and the current fingerprint has
not been acknowledged. Acknowledgment records the current fingerprint only; it
never rewrites captured source references. A later upstream change re-raises
the review state. Upstream changes never delete or regenerate Build content,
progress or layout.

Layout-only Design changes and canvas viewport changes do not invalidate Build.
A presentational-only Spec change does not mark Build for review: the captured
Spec is compared by its meaningful requirement revision, while the exact
document revision stays in provenance. AC, feature hierarchy, Tech Stack and
applicable Design content comparisons are already semantic.

## Assistant compatibility

Real Workspace Assistant generation remains outside P10 (M14 not migrated).
Existing Build proposals stay deferred browser metadata
(`buildDeferredState.proposals`). Applying one goes through
`applyBuildProposalFn` with base plan revision, source fingerprint, canonical
task validation and an immutable `ai-assisted` checkpoint. Conversations and
unaccepted proposals remain deferred. No provider usage is fabricated for mock
Assistant behavior.

## Export and implementation handoff

The existing export page builds its archive from the canonical
`ProjectRecord` (it refetches the project before preparing), so Build export
consumes PostgreSQL state: phases, stable task ids, objectives, implementation
scope, verification requirements, dependencies, requirement/criterion
references, Design screen references and current status. Export triggers no AI
generation and records no usage. An exported plan is not evidence that
implementation occurred.

## CLI and external implementation progress (deferred)

`TaskProgressEventSchema`, `TaskCliStateSchema`, the mock CLI progress service
and migration matrix M22 remain prototype-only. The CLI state is deferred
browser metadata. There is no real CLI transport, credential lifecycle or
authorization contract, so M22 is **not** marked migrated. Simulated CLI events
cannot mutate canonical progress under trusted external provenance; the
canonical `set-status` mutation always records `manual`.

## Overlay retirement

The active overlay (`specenter.project-artifacts.v1`) no longer holds Build
authority. Retired keys (`taskGenerationResult`, `taskWorkspaceState`,
`buildDownstreamStatus`, `taskGraphPreview`) remain raw on disk (UD06) and are
never read back as authority. Deferred Build metadata is stored under the
strict deferred-only projection `buildDeferredState` (conversations, active
conversation id, unaccepted proposals, prototype CLI state, processed event
ids). Legacy `taskWorkspaceState` is salvaged only for those deferred fields.
Canonical Build always wins; there is no fallback to legacy Build after a
server failure, and legacy-only projects cannot satisfy canonical generation
prerequisites.

## Migration matrix

- **M10 (Task Generation): MIGRATED** in P10 after real Build generation,
  canonical acceptance and persistence were verified.
- **M03 (Projects):** Build responsibilities added (`task_artifacts`,
  `task_versions`); deferred Build assistant metadata remains.
- **M14 (Task Assistant): NOT MIGRATED** (real Assistant generation deferred).
- **M22 (CLI Progress): NOT MIGRATED** (no approved real CLI contract).

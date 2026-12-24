# Specenter — Spec & Acceptance Criteria Persistence and Generation (P08)

P08 replaces the prototype Spec/Acceptance Criteria pipeline with real 9Router
generation through the existing durable worker, canonical PostgreSQL documents
and immutable version history, server-authoritative acceptance, revision-safe
editing, and canonical Spec-to-AC freshness. Design was implemented in P09
([design-persistence.md](design-persistence.md)) and Build in P10
([build-persistence.md](build-persistence.md)). The Workspace Assistant remains
transitional.

## Canonical storage

Schema: `src/db/schema/workspace.ts` (registered in `src/db/schema/index.ts`).
Migrations: `drizzle/0007_wet_puma.sql` (four tables) and
`drizzle/0008_big_psynapse.sql` (preview and requirement-digest columns).

| Table           | Responsibility                                                                                                                                                                                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prd_documents` | One current Spec per project: `content`, `section_mappings`, `document_revision`, `meaningful_revision`, `write_revision`, source Discovery/Stack/Feature revisions, acknowledged context revision, stored `main_preview`.                                                                      |
| `prd_versions`  | Immutable Spec snapshots: `sequence`, `revision`, `meaningful_revision`, content, mappings, `source`, `title`, `operation_id`, `restored_from_version_id`, historical source revisions.                                                                                                         |
| `ac_documents`  | One current AC artifact per project: `criteria`, optional `document`, semantic `revision`, `write_revision`, `source`, `next_display_number`, partial generation, Spec source revisions, acknowledged revision, affected requirement ids, per-requirement digests, stored `acceptance_preview`. |
| `ac_versions`   | Immutable AC snapshots: criteria, document sections, source, title, Spec source revisions, next display number, `operation_id`, `restored_from_version_id`.                                                                                                                                     |

Design rulings:

- `prd_workspace_states` and `ac_workspace_states` were **not** created as
  separate tables. The P08-owned part of workspace state is the current document
  plus canonical freshness fields; conversations and proposals remain deferred
  browser-overlay responsibilities until the Workspace Assistant migrates. This
  is a logical-responsibility decision, not a claim that workspace state is fully
  persisted.
- Every document/version row belongs to exactly one project
  (`project_id -> projects.id`, `ON DELETE restrict` while UD04/UD06 are
  unresolved). `prd_versions.document_id`/`ac_versions.ac_document_id` prevent
  cross-project version attachment.
- Current state and history are separate rows. Autosave never writes versions;
  version creation never rewrites the current document implicitly.
- `ux_prd_versions_operation_id` / `ux_ac_versions_operation_id` (partial unique
  indexes) guarantee one accepted generated version per durable operation.
- Pure previews are derived from canonical content at every write
  (`deriveSpecMainPreview`, `deriveAcceptancePreview`) and stored beside it for
  cheap library listings. Library list responses never load version history.

## Revision model

| Concept                | Field                                                                                           | Meaning                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Spec content identity  | `prd_documents.document_revision`                                                               | `computeContentRevision(content)` digest of the editor document                 |
| Spec semantic identity | `prd_documents.meaningful_revision`                                                             | `computeMeaningfulRequirementRevision(content)` (presentational marks stripped) |
| Spec write concurrency | `prd_documents.write_revision`                                                                  | Monotonic integer; every mutation requires the expected value                   |
| Spec version identity  | `prd_versions.id` + `sequence`                                                                  | Immutable snapshot identity and deterministic ordering                          |
| AC semantic identity   | `ac_documents.revision`                                                                         | `computeAcRevision(criteria)`                                                   |
| AC write concurrency   | `ac_documents.write_revision`                                                                   | Monotonic integer; every mutation requires the expected value                   |
| AC source identity     | `ac_documents.source_prd_revision`, `source_meaningful_prd_revision`, `source_feature_revision` | Canonical Spec/scope revisions captured at generation                           |
| AC review state        | `acknowledged_prd_revision`, `affected_requirement_ids`                                         | User acknowledgment is distinct from synchronization                            |

A content hash alone is never used for write concurrency. Meaningful revisions
remain the semantic contract for downstream invalidation; write revisions guard
every mutation.

## Durable Spec generation

- Operation type: `spec.generate-document` (`src/schemas/ai.ts`).
- Registration: `startSpecGenerationOperation` /
  `startSpecGenerationForAccount` in `src/server/ai/spec-operations.ts`, reusing
  `registerAndEnqueueDurableOperation` (`src/server/ai/durable-operations.ts`) and
  the existing `ai-operation-execute` queue with `{ operationId }` payloads.
  Registration is server-authoritative: the browser supplies only `projectId`,
  optional `expectedPrdWriteRevision` (existing-document guard), optional
  bounded instruction and optional `confirmWithoutWireframe` (explicit user
  decision). It cannot supply source revisions; a cached canvas snapshot never
  makes a valid canonical source look stale. The request
  fingerprint hashes the source-only executable input (instruction excluded)
  and `resolveIdempotentOperationId` derives the operation id, so duplicate
  clicks, multiple tabs, interrupted enqueues and refresh recovery converge on
  one operation.
- Authorization: `resolveAuthorizedSpecProject` (`src/server/ai/context.ts`)
  allows the `features` stage (initial generation) and `workspace` (recovery),
  while enforcing authenticated ownership, active lifecycle, non-deletion and
  the existing planning lock elsewhere.
- Trusted source: `resolveSpecGenerationSource` in
  `src/server/ai/spec-generation.ts` cross-checks confirmed Discovery, accepted
  Tech Stack, the Feature Generation handoff (embedded copies and revisions),
  the Feature Canvas hierarchy revision, and the optional Wireframe source
  revision. Browser-supplied project content is never accepted.
- Explicit Wireframe decision: a Wireframe artifact means `included`; without
  one, a persisted `projects.wireframe_decision` with `status = 'skipped'` and
  the current canvas `hierarchyRevision` is required. Registration without a
  current decision fails safely with `wireframe-decision-required` before any
  provider call. `confirmWithoutWireframe: true` records the skipped decision
  (`recordWireframeSkipDecision`) bound to the current hierarchy revision, then
  re-resolves the canonical source; it never mutates the canvas or its write
  revision. Migration: `drizzle/0016_typical_black_cat.sql`.
- Executable input: `SpecGenerationExecutableInputSchema` stores only
  server-computed revisions (project, Discovery, Stack, hierarchy, canvas write,
  Wireframe, `wireframeDecision`, handoff fingerprint, optional target write
  revision) plus a bounded instruction.
- Worker dispatch: `runDurableAiOperationJob` (`src/server/ai/worker-handler.ts`)
  validates the executable input, ownership/access, canonical source freshness
  and target eligibility, claims the operation atomically, monitors persisted
  cancellation, and calls `executeSpecDocumentGeneration`. The Spec worker does
  not re-check sources after execution: a validated provider result is stored
  on the operation and canonical acceptance re-verifies the captured source, so
  a rejected result stays recoverable without another provider call.
- Provisional progress: when streaming is enabled (provider model or injected
  stream generator), structurally complete sections are persisted under
  `execution_operations.progress.prd` (bounded ≤ 64 KiB, throttled, cleared on
  terminal states) and rendered read-only in the Spec workspace. The provider
  `summary` field is the streamed Assistant text; no extra provider call is made.
- Trusted prompt: `SPEC_GENERATION_SYSTEM_PROMPT` and
  `buildSpecPromptContext`; project material is serialized inside
  `<project_data>` as untrusted data.
- Adaptive structure: the model chooses sections. No fixed PRD template is
  enforced.
- Model output: `SpecModelDocumentSchema` (`src/features/prd/domain/generation/model-document.ts`)
  is a bounded outline (title, summary, sections with heading/level/featureRefs/
  blocks). Plain-string blocks are normalized to paragraphs. It is converted
  deterministically by `buildEditorDocumentFromModelDocument` into editor JSON.
- Editor validation: `validatePrdDocument` and `validateSectionMappings`
  (`src/features/prd/domain/document-validation.ts`) whitelist the actual
  installed Tiptap nodes/marks/attributes, reject unsafe links and malformed
  structures, enforce bounded depth/nodes/marks/text/table sizes, unique block
  identities, and mappings to real headings and canonical feature ids.
- Requirement identity: `normalizeBlockIdentities` assigns stable heading/
  block ids; TOC headings are the requirement identities. Existing unique ids
  are preserved across edits, comparisons and restoration.
- Repair: `executeStructured` shares one coordinated attempt budget; invalid
  output receives bounded validation feedback. The prototype `buildAdaptivePrd`
  document is never substituted.
- Limits: `AI_OPERATION_LIMITS['spec.generate-document']` (240s overall
  deadline, 24k output tokens, 3 attempts). Queue expiration is 300s
  (`AI_OPERATION_QUEUE_EXPIRATION_SECONDS`).

## Durable Acceptance Criteria generation

- Operation type: `ac.generate-criteria`.
- Registration: `startAcGenerationOperation` / `startAcGenerationForAccount`
  in `src/server/ai/ac-operations.ts`.
- Authorization/source: `resolveAuthorizedWorkspaceProject` plus
  `resolveAcGenerationSource` (`src/server/ai/ac-generation.ts`) require a
  committed canonical Spec document and a valid Feature Canvas. The browser's
  `PrdDocument` copy is never authoritative.
- Executable input: `AcGenerationExecutableInputSchema` captures the Spec
  document id, document/meaningful/write revisions and feature hierarchy
  revision (plus bounded instruction).
- Worker dispatch: `prepareAcGeneration` revalidates the Spec, feature revision
  and target AC write revision before and after execution, then
  `executeAcceptanceCriteriaGeneration` runs.
- Trusted prompt: `AC_GENERATION_SYSTEM_PROMPT` and `buildAcPromptContext`
  (requirement sections with ids, bounded capability ids, untrusted-data
  boundary).
- Model output: `AcModelOutputSchema` (`src/features/ac/domain/generation/model-criteria.ts`).
  The model supplies logical content; `buildCanonicalAcResult` assigns
  criterion ids, display ids, ordering and source revisions, validates
  scenario/rule semantics, resolves feature references (exact id, unique
  title, or subfeature-to-feature) and requirement references (exact heading id
  or unique heading text), and rejects unknown references.
- Document sections: optional `scope`, `glossary`, `calculationReference`,
  `confirmedDecisions`, `nonFunctional`, `definitionOfDone` from
  `AcGeneratedDocumentSchema`; populated only when relevant.
- Coverage: criterion seeds become a canonical workspace through
  `createAcWorkspaceFromGeneration` (`src/features/ac/domain/criteria.ts`),
  reusing `computeCoverage` for honest incomplete coverage and existing
  `partialGeneration` semantics.
- Repair: the same bounded `executeStructured` budget. Mock criteria are never
  substituted after a provider failure.
- Limits: `AI_OPERATION_LIMITS['ac.generate-criteria']` (180s, 14k output
  tokens, 3 attempts).

## Server-authoritative acceptance

Durable results are not artifacts. Acceptance is a separate owner-scoped
PostgreSQL transaction in `src/server/projects/spec-store.ts`
(`acceptSpecGenerationRow`) and `src/server/projects/ac-store.ts`
(`acceptAcGenerationRow`), exposed through `acceptSpecGenerationFn` /
`acceptAcGenerationFn`.

Spec acceptance:

1. Lock the owned project row; verify active lifecycle and stage.
2. Load the operation by id, owner, project, type `spec.generate-document`,
   worker mode and `succeeded`.
3. Parse the stored `SpecGenerationResultPayloadSchema` result. A browser
   document is never accepted.
4. Duplicate acceptance is detected by the accepted version's
   `operation_id` and returns current state (including later manual edits).
5. Re-verify every planning source (and the executable input) before writing.
   A mismatch returns `stale` with a bounded `detail` naming the drifted fields
   (`wireframeRevision`, `wireframeDecision`, `hierarchyRevision`,
   `discoveryRevision`, `stackRevision`, `handoffFingerprint`,
   `prdWriteRevision`, …). A missing/stale Wireframe decision is reported as
   `stale` with `wireframeDecision`; registration rejects it as
   `wireframe-decision-required`. The client
   maps this to `source-conflict` (Review scope) with a stage-specific message;
   `Retry saving` is offered only for genuine save failures.
6. Upsert the current `prd_documents` row and insert the initial immutable
   `prd_versions` row (`source = 'generated'`, `operation_id`).
7. Persist a canonical `InitialPrdHandoff` derived from the accepted Spec
   (sections/mappings/traceability), advance to `workspace`, bump the project
   revision, and commit.

AC acceptance follows the same pattern, additionally verifying the Spec
document id/revision/meaningful/write revisions, feature revision, canonical
criteria references, and existing AC protection. It creates `ac_documents`
(write revision 1) and the initial `ac_versions` row atomically. Design and
Build acceptance in `design-store.ts` and `build-store.ts` likewise return
named drift `detail` on `stale`.

## Canonical Spec editing

The accepted canonical Spec is directly editable in `PrdWorkspacePage` through
the same Tiptap `PrdEditor` used for previews, with `editable` enabled only for
the canonical document. Each editor update normalizes block identities,
recomputes `document_revision` and `meaningful_revision`, reconciles section
mappings against canonical feature traceability, and marks the workspace dirty.
The existing 600 ms autosave then persists through `saveSpecDocumentFn` /
`saveSpecDocumentRow` with `expectedWriteRevision`; stale writes are rejected,
and saves serialize through the existing chain. A save that finishes while the
user has kept typing returns the workspace to `dirty` so the newer document is
saved rather than silently lost. Provisional generation previews and historical
version previews never enable editing, and no second persistence path is
introduced.

## Provisional progress and streaming

Durable worker operations may persist bounded previews in
`execution_operations.progress` (JSONB) under artifact namespaces
`{ prd?, ac?, design?, build? }`; see
[ai-execution.md](ai-execution.md#progress-and-streaming-contract) for limits,
fencing, throttling and retention. Progress is a preview only: it is exposed on
the public operation record only while the operation is nonterminal, cleared on
every terminal state, and never written into canonical artifact rows, revisions,
version history or implementation progress. The browser reads it through the
existing polled operation status request; no SSE route is used. The Assistant
keeps one evolving message per operation with real lifecycle steps; completion
and artifact cards appear only after canonical acceptance.

Failed persistence rolls back the whole transaction; the successful operation
result remains available for a retry that makes no additional provider call and
writes no additional usage. A `stale` acceptance is a genuine source change, not
a save failure: the UI offers Review scope instead of Retry saving.

## Editing, autosave and concurrency

Transport: `src/schemas/workspace.ts` (strict inputs) →
`src/services/project-functions.ts` → `src/server/projects/workspace-operations.ts`
→ `spec-store.ts` / `ac-store.ts`.

- `SaveSpecDocumentInputSchema` carries only editor content, mappings, an
  optional acknowledged context revision and the expected write revision.
- `SaveAcDocumentInputSchema` carries criteria, optional document sections,
  optional review acknowledgment and the expected write revision.
- Server-controlled and never assignable by the browser: owner, project,
  document identity, generation provenance, versions, source revisions,
  timestamps, write revisions, downstream state and usage.
- Every mutation locks the project and artifact rows, checks the expected write
  revision, validates content/references, recomputes semantic revisions, and
  performs one conditional update.
- The Spec workspace (`src/features/prd/prd-workspace.tsx`) and AC workspace
  (`src/features/ac/ac-workspace.tsx`) serialize saves; each request uses the
  write revision returned by the previous accepted save. Out-of-order responses
  are ignored when the local document changed during a save.
- Pending saves are flushed before Generate AC, design/build generation,
  proposal application and version restoration.
- On failure, unsaved editor content stays local, an honest retry banner is
  shown, and no LocalStorage "success" is reported.

## Version history

- Creation: initial generated version at acceptance; manual/AI-assisted
  checkpoints through `createSpecVersionFn`/`createAcVersionFn` and proposal
  application; restored versions through `restoreSpecVersionFn`/
  `restoreAcVersionFn`. Ordinary autosave does not create versions.
- Immutability: no client input can rewrite historical content, ownership,
  timestamps or provenance. Server code never updates version rows.
- Retrieval: versions are composed into workspace detail responses
  (`loadWorkspaceProject`) and available on demand through
  `listSpecVersionsFn`/`getSpecVersionFn` (and AC equivalents).
- Comparison: the existing UI/diff helpers compare immutable snapshots from the
  composed workspace, never two references to the mutable current document.
- Restoration: `restoreSpecVersionRow`/`restoreAcVersionRow` verify owner,
  lifecycle, version membership and expected write revision; archive the
  current revision when needed; copy the snapshot into a new current revision;
  insert a `restored` version with `restored_from_version_id`; preserve the
  original snapshot; and recompute drift. AC restoration restores the
  historical source revisions and clears acknowledgment so it cannot claim
  synchronization with a newer Spec.
- Retention: UD05 remains unresolved. No automatic pruning or commercial
  version limits are implemented.

## Drift detection and downstream authority

- On every meaningful Spec change, `recordSpecDrift` diffs per-requirement
  digests (`computeRequirementDigests` / `diffRequirementDigests`) against the
  AC generation baseline and accumulates `ac_documents.affected_requirement_ids`.
  AC content is never deleted or regenerated automatically.
- `acNeedsReview` is derived (`deriveWorkspaceDownstreamStatus`): a present AC
  whose `source_meaningful_prd_revision` differs from the current Spec
  meaningful revision. Acknowledgment does not rewrite generation provenance.
- P08 owns `acNeedsReview`, `affectedRequirementIds`, `lastAcSyncedPrdRevision`
  and `acknowledgedPrdRevision` in PostgreSQL. Build-owned
  `tasksNeedsReview`/`lastTasksSyncedAcRevision` stay in the deferred overlay
  (`buildDownstreamStatus`). The overlay never overrides P08 fields.

## Generation manager

`src/features/generation/generation-manager.ts` keeps the existing UI contract but
for Spec/AC:

- Uses the production adapters (`src/services/spec-generation-client.ts`,
  `src/services/ac-generation-client.ts`) which start durable server operations,
  poll owner-scoped status (`getAiOperationStatusFn`) and return a durable
  handle.
- Recovers queued/running operations, successful unaccepted results and
  terminal failures through the server records (`recoverGenerationOperations`),
  not SessionStorage.
- SessionStorage recovery is limited to deferred Design/Build targets and is
  account-scoped.
- Polling stops on terminal state, abort or account change; stopping never
  cancels durable work. Explicit Cancel calls `cancelAiOperationFn`.
- Status-retrieval retries never trigger another provider call; acceptance
  retries reuse the stored successful result.
- Nested generation boundaries inherit explicit service overrides instead of
  silently reverting to production defaults.

## Assistant compatibility

The Workspace Assistant remains transitional. Proposal application for Spec/AC
now goes through the canonical proposal boundaries
(`applySpecProposalFn`/`applyAcProposalFn`) with base revision, write revision,
content and reference validation. Conversation/proposal state remains in the
deferred overlay (`prdConversations`, `acConversations`) and is composed into
the workspace shape by `composePrdWorkspaceConversations` and the AC equivalent in
`src/services/project-artifacts.ts`. Conversation writes cannot rewrite canonical
documents or history. No provider usage is fabricated for mock assistant
behavior. Real assistant generation is not migrated in P08.

## Overlay retirement and legacy compatibility

The active overlay (`specenter.project-artifacts.v1`, `src/services/project-artifacts.ts`)
now carries only deferred responsibilities:

- `prdConversations`, `acConversations`
- `projectAssistantState`
- `designProposals` (deferred Design Assistant proposal metadata only)
- `buildDeferredState` (deferred Build conversations, unaccepted proposals and prototype CLI state only)
- `mainPreview` only for the pre-workspace Feature Seed case

Retired from active authority (raw data preserved on disk): `prdWorkspaceState`,
`acWorkspaceState`, `acceptanceCriteriaGenerationResult`,
`downstreamArtifactStatus`, `acceptancePreview`, plus the earlier P05/P07 keys.
Legacy conversations are salvaged for read compatibility; legacy documents and
versions are **not** uploaded to PostgreSQL or deleted (UD06 unresolved).
Existing legacy-only projects keep their raw local data but cannot satisfy
canonical generation prerequisites, and their legacy Spec/AC documents are not
presented as canonical artifacts.

The `spec-handoff-committed` project transition remains declared but has no
active runtime consumer; `applyWorkspaceTransitionRow` rejects it (and the other
non-workspace metadata transitions) without advancing a project, so it cannot
bypass canonical Spec prerequisites.

## Downstream source contract for P09 (implemented)

P09 captured from canonical state:

- Spec document id: `prd_documents.id` (domain `prdWorkspaceState.document.id`)
- Spec version identity: `prd_versions.id`/`sequence`
- Spec revisions: `document_revision`, `meaningful_revision`, `write_revision`
- AC identity: `ac_documents.id` (domain `acWorkspaceState`)
- AC version identity: `ac_versions.id`/`sequence`
- AC revisions: semantic `revision`, `write_revision`, and Spec source revisions
- Feature context: `projects.feature_canvas_state.hierarchyRevision` and node ids
- Wireframe: `projects.wireframe_state.revision` when applicable
- Freshness/review: `downstreamArtifactStatus.acNeedsReview`,
  `affectedRequirementIds`, `acknowledgedPrdRevision`

The implemented Design provenance and acceptance contracts are documented in
[design-persistence.md](design-persistence.md). P09 rejects stale sources rather
than reading whatever is current at render time and does not persist Design
through the browser overlay.

# Specenter — Design Generation and Workspace Persistence (P09)

P09 replaces the prototype Design pipeline with real 9Router generation through
the existing durable worker, canonical PostgreSQL Design content, independent
layout persistence, immutable version history, server-authoritative acceptance
and a parser-based HTML safety boundary. Design Assistant generation remains
transitional; Build was implemented in P10
([build-persistence.md](build-persistence.md)).

## Canonical storage

Schema: `src/db/schema/design.ts` (registered in `src/db/schema/index.ts`).
Migration: `drizzle/0009_shocking_martin_li.sql`.

| Table               | Responsibility                                                                                                                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `design_directions` | One current Design Direction per project: `direction` (validated `ProjectDesignDirection`), semantic `revision`, integer `write_revision`. Used by the next generation; a direction change never rewrites accepted screen HTML.                                                                         |
| `design_artifacts`  | One current Design artifact per project: `version_id` (content version identity), `content_revision`, `write_revision` (content concurrency), `layout_revision` (independent layout concurrency), `design_direction` snapshot, `source_references`, content `screens`, layout JSONB and timestamps.     |
| `design_versions`   | Immutable historical content snapshots: per-artifact `sequence`, `version_id`, `content_revision`, `screens`, historical `design_direction`, exact `source_references`, `source` (`generated`, `manual`, `ai-assisted`, `restored`), `title`, `operation_id`, `restored_from_version_id`, `created_at`. |

Design rulings:

- Content and layout are separate columns with separate write revisions. A
  frame move (`design_artifacts.layout`, `layout_revision`) never rewrites screen
  HTML, advances `version_id`, creates history, or bumps `write_revision`.
- Current state and history are separate rows. Autosave never writes versions;
  version insertion never rewrites the current artifact implicitly.
- `design_proposals` and `design_history` were **not** created as separate
  tables. Assistant proposals remain deferred browser-overlay metadata until the
  Workspace Assistant migrates; history is `design_versions`. This is a logical
  responsibility decision, not full Assistant persistence.
- Every row belongs to exactly one project (`project_id -> projects.id`,
  `ON DELETE restrict` while UD04/UD05/UD06 are unresolved).
  `design_versions.artifact_id` prevents cross-artifact attachment.
- `ux_design_versions_operation_id` (partial unique) guarantees one accepted
  generated version per durable operation.

## Projection

`src/server/projects/workspace-records.ts` composes canonical Design into the
existing project contract:

- `designGenerationResult` (`ProjectDesignArtifact`): current screens with layout
  merged, current direction, canvas state, and immutable history projected as
  `DesignHistoryEntry[]`.
- `designDirection`: the current `design_directions` row, or the artifact's
  snapshot when no direction row exists.
- `designWriteRevision`, `designLayoutRevision`.
- `designNeedsReview`: derived by `deriveDesignNeedsReview` when captured Spec,
  AC, feature hierarchy or Direction revisions no longer match.

Library list responses never load Design HTML or versions. Only workspace detail
loads them.

## Revision model

| Concept            | Field                                                       | Meaning                                                      |
| ------------------ | ----------------------------------------------------------- | ------------------------------------------------------------ |
| Content identity   | `design_artifacts.content_revision`                         | `computeDesignContentRevision(screens)` (layout excluded)    |
| Content version    | `design_artifacts.version_id`                               | Advances on every content mutation                           |
| Content write      | `design_artifacts.write_revision`                           | Monotonic integer; every content mutation requires the value |
| Layout write       | `design_artifacts.layout_revision`                          | Monotonic integer; independent of content                    |
| Direction identity | `design_directions.revision`                                | `computeDesignDirectionRevision(direction)`                  |
| Version identity   | `design_versions.id` + `sequence`                           | Immutable snapshot identity and deterministic ordering       |
| Source provenance  | `source_references` (`ProjectDesignSourceReferencesSchema`) | Exact Spec/AC/Feature/Direction revisions at capture         |

`ProjectDesignSourceReferencesSchema` keeps the required compatibility fields
`specificationVersionId`/`acceptanceCriteriaVersionId` (they carry the current
document/artifact revision digests, matching the prototype semantics) and adds
the exact canonical document ids, content/meaningful revisions, write revisions,
AC source Spec revisions, feature hierarchy revision and Direction revision. The
latest historical version id is never substituted for current content revision.

## Design Direction

- Resolution remains the existing pure `resolveDesignDirection`
  (`src/features/design/domain/design-generation.ts`): a recorded selection
  wins, otherwise a domain/platform-aware deterministic default. No wizard or
  new workflow step is introduced, and there is no selection UI.
- Provenance is honest: `deterministic-default` is never relabelled as
  AI-generated.
- `validateDesignDirection` (`src/features/design/domain/direction-validation.ts`)
  treats the direction as untrusted data: bounded preset/template identifiers,
  hex-or-named colors, safe font-family characters, bounded token names/values
  and rejects executable CSS (`url(`, `@`, `expression(`, braces, `javascript:`).
- Canonical persistence overrides legacy local direction. Each historical Design
  version preserves the direction used by that version.
- A meaningful direction change is detectable through its revision. It never
  overwrites accepted screen HTML automatically.

## Durable Design generation

- Operation type: `design.generate-screens` (`src/schemas/ai.ts`).
- Registration: `startDesignGenerationForAccount` /
  `startDesignGenerationOperation` (`src/server/ai/design-operations.ts`), using
  `registerAndEnqueueDurableOperation` (`src/server/ai/durable-operations.ts`)
  and the existing `ai-operation-execute` queue with `{ operationId }` payloads.
- Authorization: `resolveAuthorizedWorkspaceProject`
  (`src/server/ai/context.ts`) enforces authenticated ownership, active
  lifecycle, non-deletion and the completed-planning stage.
- Canonical sources: committed Spec (`prd_documents`), committed AC
  (`ac_documents`), Feature Canvas (`projects.feature_canvas_state`) and the
  persisted Design Direction. Browser-supplied project, Spec, AC or Design
  snapshots are never accepted as authority.
- AC freshness: if the AC's `sourceMeaningfulPrdRevision` differs from the
  current Spec meaningful revision and the user has not acknowledged that exact
  revision (`acknowledgedPrdRevision`), generation is rejected as `stale`.
  Acknowledgment is not synchronization and is preserved in provenance.
- Applicability: `resolveDesignApplicability` keeps the existing behavior for
  UI-bearing and non-UI projects (`invalid` for non-UI generation). The route and
  Build bypass semantics are unchanged.
- Executable input: `DesignGenerationExecutableInputSchema` stores only
  server-computed project/Spec/AC/Feature/Direction revisions plus an
  optional bounded instruction. It contains no prompt, provider setting, project
  copy or generated HTML.
- Worker dispatch: `prepareDesignGeneration` in
  `src/server/ai/worker-handler.ts` validates the executable input,
  ownership/access, canonical sources, target eligibility and direction before
  claiming. A source that changes while the worker runs does not discard the
  finished frames: `acceptDesignGeneration` compares every source revision and
  rejects the result as `stale` before anything becomes canonical.
- Request identity: `designRequestFingerprint` covers the canonical sources only.
  Instruction and frame retry are excluded, so recovery finds an operation
  however it was started, and a repeated start joins the active operation.
- Trusted prompt: `DESIGN_GENERATION_SYSTEM_PROMPT` and
  `DESIGN_SCREEN_SYSTEM_PROMPT` in `src/server/ai/design-generation.ts`; project
  material is serialized inside `<project_data>` as untrusted data.

### Shared design contract (S03)

Before any screen is generated, `resolveDesignContract`
(`src/features/design/domain/design-contract.ts`) derives **one** project-specific
contract from the canonical sources:

| Field               | Source                                                              |
| ------------------- | ------------------------------------------------------------------- |
| Brand name and mark | project name                                                        |
| Color tokens        | Design Direction palette + direction tokens                         |
| Typography          | Design Direction typography                                         |
| Platform            | product platform (desktop / mobile)                                 |
| Icon system         | one fixed inline-SVG stroke family                                  |
| Layout groups       | classification of screens into auth / application / public / mobile |
| Navigation          | one ordered label list per layout group                             |
| Sample identity     | one name, role, period and currency shared by every screen          |
| Contract revision   | deterministic FNV-1a digest of the meaningful inputs                |

The contract is persisted with the design artifact's `sourceReferences` (its
revision is part of the executable input and the stale-source check), so a
change to the contract invalidates a stale generation rather than silently
producing mismatched screens.

**Layout shells.** Each screen belongs to one layout group. The shell markup
(brand block, sidebar or tab bar, navigation labels/order and active state) and
its CSS are generated deterministically by `layoutShellMarkup` /
`layoutShellCss`; the model produces only the screen's content region and never
the shell. `composeScreenWithShell` places the content region inside the
contract's shell, so two screens in the same group cannot disagree about
application structure. Intentional differences (auth screens, public pages,
mobile navigation) are legitimate distinct groups.

### Screen planning and multi-call strategy

1. One bounded manifest call (`DesignScreenManifestSchema`,
   `src/features/design/domain/generation/model-screens.ts`) plans screens with a
   logical key, name, purpose, type, feature/criterion references, device,
   interactions and optional shared visual notes.
2. The server validates the manifest against canonical feature node ids and
   criterion ids, assigns stable authoritative ids (`assignDesignScreenId`), and
   derives viewports from `DESIGN_DEVICE_VIEWPORTS`. A plan that repeats a page
   on the same device is sent back for repair; in a mobile project every frame
   is mobile.
3. The server resolves the shared design contract from the accepted manifest and
   assigns each screen its layout group deterministically.
4. One HTML call per screen (`DesignScreenHtmlSchema`) runs with concurrency 2.
   Each call receives the shared contract, its layout shell markup/CSS, the
   screen plan and the Design Direction.
5. All calls share one durable parent operation, its attempt/usage hooks, its
   cancellation signal, a shared deadline and a global provider-call budget.
   Each frame settles on its own: a failed screen never aborts its siblings. If
   any frame is unfinished the operation fails, so a partial set is never
   accepted.

### Frame lifecycle and drafts

`DesignProvisionalDocumentSchema` (`provisional-design.ts`) is the draft of a
running or interrupted operation. As soon as the manifest is valid it holds every
planned frame with its final screen id, name, device, viewport and references,
so placeholder, preview, retry and accepted screen are one frame.

- Frame states: `queued`, `generating`, `validating`, `ready`, `failed` (with a
  sanitized cause) and `cancelled`. `attemptId` identifies the provider attempt
  that last changed the frame.
- The worker writes a snapshot when a frame changes state, never per token.
  Writes are coalesced and the last one is always flushed.
- When the operation ends, waiting frames become `cancelled` and the draft stays
  on the failed or cancelled operation row. The Design artifact, its layout and
  its history are not touched.
- After `DESIGN_PROVIDER_FAILURE_LIMIT` consecutive frames are lost to the
  provider, the remaining frames are not sent.

### Frame retry

`startDesignGeneration` accepts `retry: { operationId, frameIds }`. The server
loads the draft of that operation (`design-drafts.ts`, scoped to account, project
and type), requires the same source fingerprint, and rejects frames that are
already finished. The new operation reuses the stored plan, visual direction,
instruction and finished screens, and calls the provider only for the requested
frames. It succeeds when no frame of the plan is unfinished.

### Canvas

`DesignSurface` renders planning, generation, interruption and the accepted
design with one mounted `DesignCanvas`. Draft positions come from the same
layout function the server uses for the accepted design
(`buildDraftDesignArtifact`), so frames do not move on acceptance.

Ready frames of a draft can be edited, and all its frames can be moved and change
device, while other frames are still generated. These changes
(`draft-changes.ts`) are kept apart from the generated draft, in the generation
manager and the tab's `sessionStorage`, so a later snapshot or a frame retry
cannot overwrite them:

- An edit records the revision of the generated HTML it was made on and is applied
  to no other content.
- After acceptance the changes go through the ordinary `updateDesignLayout` and
  `updateDesignContent` writes. The generated content stays in the version
  history, and the operation completes only after these writes.
- If that write fails, the operation is `save-failed` and Retry saving repeats only
  the write. If the page closed in between, reopening the project in the same tab
  finishes it.
- Text that is being typed keeps the draft on screen until it is committed or
  discarded.
- The accepted design continues the draft's undo history, as long as its frames
  hold the content the draft left behind.

A ready frame or element of a draft can be attached to the assistant. The
selection is bound to the draft (`designDraftId`) and moves to the accepted
artifact version once the design and its edits are saved. A request can be sent
from then on, because a proposal needs an artifact version to apply to; the
composer keeps the selection and the typed text until that point.

### Layered completeness validation

`validateScreenCompleteness` runs on every generated screen before acceptance,
in addition to the existing structural/safety validation:

1. Output completeness and provider finish reason (`executeStructured`).
2. HTML structure and safety (`validateDesignScreenHtml`).
3. Required content region: the shell regions (nav/aside/header) are stripped and
   the remaining content must carry readable text. A syntactically valid document
   containing only a sidebar and an empty `<main>` fails acceptance; a deliberate
   empty-state screen (real guidance and an action) passes.
4. Shared layout compatibility: an application screen must not render the
   application shell or its navigation inside the content — `<nav>`, `<aside>`
   and `sp-shell*` classes are rejected; the server composes the shell from the
   contract.
5. Consistency with the accepted design contract: the shell is composed from the
   contract, never from model output. The model returns a complete document whose
   `<body>` contains only the screen-specific content region.

Completeness uses structural and rendered evidence, never an arbitrary
whole-document length threshold.

### Limits and repair

`AI_OPERATION_LIMITS['design.generate-screens']` and
`src/server/ai/design-generation.ts` define mutually compatible bounds:

| Limit                                  | Value                                           |
| -------------------------------------- | ----------------------------------------------- |
| Shared operation deadline              | 420 s                                           |
| Per-attempt timeout                    | 120 s, never beyond the operation deadline      |
| Manifest output tokens / attempts      | 12,000 / 3                                      |
| Screen output tokens / attempts        | 24,000 / 4                                      |
| Maximum generated screens              | 8                                               |
| Provider and network retry wait        | 1.5 s, doubled per failure                      |
| Maximum provider calls (global)        | 30                                              |
| Screen concurrency                     | 2                                               |
| Queue expiration                       | 480 s (`AI_OPERATION_QUEUE_EXPIRATION_SECONDS`) |
| Per-screen HTML / total artifact bytes | 160,000 / 1,200,000 (`src/schemas/design.ts`)   |

Repair uses the existing coordinated `executeStructured` budget with validation
feedback (schema issues and up to 12 HTML-safety issues). No prototype screens,
deterministic HTML or mock artifact are substituted after a provider failure.

### Output model

The model supplies only logical plan content and HTML. The server constructs
screen ids, project/artifact identity, viewport, timestamps, initial layout,
source references and provenance. The validated result payload is
`DesignGenerationResultPayloadSchema`; it is stored on the operation and is not
an artifact until accepted.

## HTML and CSS security boundary

Authoritative validation: `validateDesignScreenHtml` /
`validateDesignScreenSet` (`src/features/design/domain/html-safety.ts`) on top of
the existing Design tokenizer (`inspectDesignHtmlStructure` in
`src/features/design/domain/content-editing.ts`). It is parser-based, never
regular-expression-only.

- Allowed content: a bounded HTML element allowlist plus inert inline SVG
  primitives; ordinary inert attributes (`class`, `id`, `style`, `role`,
  `aria-*`, `data-*`, form-field presentation attributes, SVG geometry).
- Prohibited: any tag outside the allowlist (including `script`, `iframe`,
  `object`, `embed`, `base`, `link`), `on*` handlers, `srcdoc`, `formaction`,
  `target`, `ping`, `download`, `http-equiv`, external `src`/`href`,
  `javascript:`/`data:text/html` URLs, meta refresh, external CSS `url()`,
  `@import`, `expression()`, `behavior`, `-moz-binding`, `@font-face`,
  `image-set()`.
- Images: only bounded `data:image/{png,jpeg,gif,webp};base64` resources.
- Links: fragment-only (`#...`); forms have no action/method and submit-type
  buttons are rejected.
- Bounds: 160 KB per screen, 1.2 MB per artifact, 2,500 elements, depth 40,
  60,000 text characters, 80,000 CSS characters, 64 attributes per element,
  2,000 characters per attribute value.
- Empty or visually meaningless documents are rejected after parsing; valid
  documents are never silently truncated.

Runtime isolation is preserved: display frames use `sandbox=""`; the editing
surface uses `allow-scripts` only (never `allow-same-origin`). The editing copy is
prepared by `prepareDesignEditingHtml`, which strips active/external content,
injects a restrictive CSP and one trusted nonce bridge. Parent messages are
validated by `parseDesignEditMessage`/`isTrustedDesignEditMessage` (schema,
source window/frame, session, project, artifact, version, screen).

The same boundary covers generated screens, manual content edits, Assistant
proposal application and historical restoration.

## Server-authoritative acceptance

`acceptDesignGenerationRow` (`src/server/projects/design-store.ts`) runs one
owner-scoped transaction:

1. Lock the owned project row; require active lifecycle and `workspace` stage.
2. Load the operation by id, owner, project, type `design.generate-screens`,
   worker mode and `succeeded`.
3. Parse the stored result (`AiOperationResultPayloadSchema`) and project id.
4. Lock in the established order **project → Spec → AC → Direction → Design
   artifact**.
5. Reject if an artifact exists without an accepted version for this operation
   (no regenerate-all workflow exists). A duplicate acceptance returns current
   state, preserving later manual edits/layout/restoration.
6. Verify every executable-input source revision against current canonical
   state (Spec id/document/meaningful/write, AC id/revision/write/source Spec
   revisions, Feature hierarchy, Direction id/revision) and the result's source
   references.
7. Validate screen ids, feature/criterion references and HTML safety.
8. Insert the current artifact (write revision 1, layout revision 1,
   deterministic initial layout) and the initial immutable generated version
   atomically.
9. Advance the project metadata revision and commit.

Acceptance retries reuse the stored successful result: no additional provider
call or usage record is created. A persistence failure rolls back the whole
transaction.

## Content and layout persistence

Transport: `src/schemas/workspace.ts` → `src/services/project-functions.ts` →
`src/server/projects/workspace-operations.ts` → `design-store.ts`.

- `saveDesignContentRow`: requires `baseVersionId` and `expectedWriteRevision`;
  accepts only `{ id, html }` patches for existing screens; validates the merged
  screen set; archives the superseded content when needed; advances
  `version_id`/`write_revision`; never touches layout. It bumps project metadata
  revision so in-flight generation is invalidated by a real content change.
- `saveDesignLayoutRow`: accepts only frame `position`/`device` patches and
  canvas viewport/selection; requires `expectedLayoutRevision`; validates screen
  membership, finite bounded coordinates, supported devices, zoom range and
  selected screen. It advances only `layout_revision`, creates no history,
  performs no AI call, records no usage and does not bump project revision.
- `createDesignVersionRow`, `applyDesignProposalRow`,
  `restoreDesignVersionRow`, `saveDesignDirectionRow`.
- Client coordination (`src/services/project-client.ts`): layout patches are
  narrow and idempotent, so a stale layout write reloads the current layout
  revision and retries (bounded); content writes surface stale conflicts instead
  of overwriting newer content. The canvas debounces viewport persistence by
  600 ms and persists only final positions/devices, never pointer movement.
- Inline text editing and element deletion continue through the existing
  trusted bridge and `content-editing.ts`; the resulting HTML is persisted
  through the canonical content mutation. User text is inserted with HTML
  escaping (`patchDesignElementText`), never as executable markup.
- Refresh/navigation/logout/login/another browser with the same account restore
  canonical content and layout from PostgreSQL; no Design authority remains in
  LocalStorage.

## Version history and restoration

- The initial generated version is created at acceptance, keyed by
  `operation_id`. Manual/AI-assisted checkpoints and proposal applications insert
  immutable versions. Ordinary autosave and layout updates do not.
- Retrieval is owner-scoped: composed history in the workspace detail plus
  `listDesignVersionsFn`/`getDesignVersionFn` on demand. Deterministic sequence
  ordering. The library list never loads versions.
- Historical rows preserve screen content, stable ids, direction and exact source
  references. Current saves never mutate them.
- Existing comparison UI for Design is not present in the product; versions are
  listed and can be previewed/restored. This is documented rather than inventing
  a new comparison interface.
- Restoration (`restoreDesignVersionRow`) verifies owner, active lifecycle,
  version membership and expected write revision; validates restored HTML;
  restores content, direction and provenance; reconciles layout by stable screen
  id (unchanged screens keep newer layout, new screens get deterministic
  placement, removed screens drop); archives the superseded current revision
  when necessary; inserts a `restored` version with `restored_from_version_id`;
  advances only the content revision. Historical rows are never mutated.
- Retention: UD05 remains unresolved. No pruning, version cap or paid-plan
  history restriction is introduced.

## Assistant compatibility

- Design proposals remain deferred overlay metadata (`designProposals`).
  `mergeProjectWithOverlay` attaches them to the canonical artifact for display.
- Applying a proposal persists proposal metadata locally but applies its screen
  HTML through `applyDesignProposalRow` with base version, target screen, HTML
  validation and expected write revision. Frame-scoped proposals cannot
  overwrite unrelated frames.
- Conversation/proposal writes cannot rewrite canonical Design content, layout,
  source references or history. No provider usage is fabricated for mock
  Assistant behavior.
- Real Design Assistant chat generation, new AI frame/element editing
  operations and full Assistant conversation persistence remain out of scope
  (M13 not migrated).

## Source consistency

`deriveDesignNeedsReview` reports mismatch; it never deletes or regenerates
Design. Meaningful Spec changes, AC changes, Feature scope changes and Direction
changes are detectable. Formatting-only Spec changes use the existing meaningful
revision semantics. Layout-only Feature/Design changes do not invalidate Design.
Restoring history restores its historical references and does not relabel it
synchronized with newer sources.

## P10 source contract

Build generation can consume from the canonical project detail:

- Design artifact id: `design_artifacts.id` (`designGenerationResult.id`).
- Content version: `designGenerationResult.versionId` (`version_id`).
- Content write revision: `designWriteRevision`.
- Layout write revision: `designLayoutRevision`.
- Screen identities: `designGenerationResult.screens[].id`.
- Feature mappings: `screens[].featureIds`.
- AC mappings: `screens[].acceptanceCriterionIds`.
- Source provenance: `screens[].sourceReferences` / artifact
  `sourceReferences` (Spec document id/revisions, AC id/revisions, feature
  hierarchy, Direction).
- Freshness: `designNeedsReview`.
- Non-UI applicability: `resolveDesignApplicability(project) === 'not-applicable'`.

Build must still verify these revisions in its own acceptance transaction; a
composed client record is never authoritative.

## Legacy compatibility

The active overlay (`specenter.project-artifacts.v1`) no longer holds Design
content, direction, layout or history authority. Retired keys
(`designGenerationResult`, `designDirection`) remain raw on disk (UD06) and are
never read back as authority. Deferred Design proposals are preserved (and
salvaged from legacy artifacts), as are Spec/AC conversations and Assistant
state. Build metadata is limited to the P10 deferred-only projection. Malformed
entries are isolated per field. Canonical Design always wins; there is no
fallback to legacy Design after a server failure.

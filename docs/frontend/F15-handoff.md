# F15 — Acceptance Criteria Workspace Handoff

Status: frontend implementation complete; deterministic local services only. Browser/device visual parity is assigned to F26.

## Routes and reused shell

- AC route: `src/routes/_user/projects/$projectId/ac.tsx` renders `AcWorkspacePage` from `src/features/ac/ac-workspace.tsx`.
- PRD navigation contract: `navigate({ to: '/projects/$projectId/prd', search: { section: stableSectionId } })`. The PRD route validates `section` and passes it as `targetSectionId`.
- Tasks boundary route: `src/routes/_user/projects/$projectId/tasks.tsx` renders `TasksHandoffPage`; no Task Workspace is implemented in F15.
- Reused Main Workspace shell: `WorkspaceLayout`, `WorkspaceRail`, `WorkspaceTopbar`, `ArtifactTabs` from `src/components/layout/main-workspace/`.
- Panel state starts with `activePanel = null`: AI Assistant closed, outline visible on desktop. Rail uses `SlidersHorizontal`; no three-dot menus or decorative dots.

## FigCraft references

Primary source: `design/figcraft/user.figcraft`, page `39056` (`06 · Acceptance Criteria`), 14 Light / 14 Dark top-level frames.

| Frame                                 | Light |  Dark |
| ------------------------------------- | ----: | ----: |
| Default                               | 39057 | 60698 |
| AI Assistant Open                     | 39195 | 60836 |
| Outline Closed                        | 39353 | 60994 |
| Focused Editing                       | 39454 | 61095 |
| Large Project                         | 39558 | 61199 |
| Criterion Management, Filter & Search | 39711 | 61352 |
| Requirement Traceability & Coverage   | 39768 | 61408 |
| Structured Diff                       | 39793 | 61433 |
| Version History                       | 39892 | 61532 |
| Tablet                                | 39971 | 61610 |
| Mobile                                | 40071 | 61710 |
| Recovery States                       | 40104 | 61743 |
| Generating Implementation Tasks       | 40140 | 61779 |
| Task Generation Failed                | 40183 | 61822 |

Reusable components from page `38929`: `38933` expanded criterion, `38952` collapsed, `38957` unlinked, `38966` editing, `38987` context menu, `39003` source preview, `39013`/`39025` structured diff, `39040` task artwork. Original archives were not modified.

## Structured criterion schema

`src/schemas/ac.ts` defines Zod records and named types: `AcceptanceCriterion`, `CriterionCondition`, `AcChange`, `AcProposal`, `AcConversation`, `AcVersion`, `AcWorkspaceState`.

- Required committed fields: `id`, `displayId`, `projectId`, `featureId` (nullable), `moduleTitle`, `sourceRequirementIds[]`, `title`, `givenText`, `whenText`, `thenText`, `createdAt`, `updatedAt`.
- Traceability and classification: `additionalConditions[]`, `scenarioType` (nullable), `sourcePrdRevision` (nullable), `order`.
- Given/When/Then remain separate structured strings. No Tiptap, `contenteditable`, Markdown-as-database, React Flow, ELK, or Dagre in the AC route.
- Central validation: `validateAcceptanceCriterion`, `validateAcWorkspace`, `validateAcProposal` in `src/features/ac/domain/`.

## Stable identity and display-ID policy

- `allocateAcIdentity` allocates from `nextDisplayNumber` and the highest existing `AC-###`, so restore and recovery cannot reuse a display ID.
- `displayId` is `AC-###`; internal `id` prefers the same value and falls back to `ac_<counter>_<timestamp>` on collision.
- `normalizeAcWorkspace` repairs missing/duplicate identities, fills missing display IDs, and preserves criterion content.
- `restoreAcVersion` preserves historical IDs, snapshots the current artifact as `Before restore` when not already versioned, and allocates the next display ID from the restored maximum.
- Scenario type is inferred from seed text; unclassifiable criteria keep `null`.

## Grouping, creation, and management

- `resolveFeatureId` maps subfeatures to their parent feature. `groupCriteriaByModule` resolves each criterion to its parent module, with `source:<moduleTitle>` for source-only criteria and `unresolved-feature` for broken references.
- Feature nodes inside each module render as sub-groups; modules and criteria collapse independently. `collapsedCriteria` controls compact criterion cards.
- Add criterion allocates an identity but keeps the draft uncommitted. Cancel leaves no committed record. Save validates title/Given/When/Then via `validateAcceptanceCriterion`.
- Duplicate (`duplicateCriterion`) creates a new identity and content copy. Move (`upsertCriterion` with new `featureId`) preserves identity and recomputes grouping/coverage. Delete requires dialog confirmation; Undo restores the original record through `upsertCriterion`.
- `invalidateStaleProposals` runs after every manual edit, restore, and apply.

## Search and filter combination rules

`filterCriteria` composes case-insensitive text search (ID, display ID, title, module, feature title, GWT text, additional conditions, requirement IDs), module filter, scenario-type filter, and unlinked-requirement filter. An empty query recovers all results. Header counts use the full committed artifact, not the filtered subset.

## Traceability, coverage, and review

- Requirement options come from current PRD TOC heading stable IDs via `extractTocHeadings`. `LinkRequirementDialog` selects real current-project requirement IDs; multiple links are allowed.
- Source preview resolves the stable section ID to its current heading and paragraph text. State is `current`, `changed` (when the ID is in `downstreamArtifactStatus.affectedRequirementIds`), or `missing`. Deleted requirements never silently delete criteria.
- `Open in PRD →` passes the stable section ID through the PRD route's `section` search param; missing sections open the PRD artifact only.
- Coverage counts features, not criteria. Multiple criteria under one feature do not inflate it; collapsed or filtered criteria still count. No-feature projects report zero total features. Uncovered features support manual add and deterministic AI-assisted generation through the proposal flow.
- PRD drift uses meaningful revision, not layout, scroll, appearance, coordinates, collapse state, or formatting. Affected criteria are listed for explicit per-criterion review.
- Acknowledgment persists through `saveAcWorkspace({ acknowledgeReview: true })`, which clears `acNeedsReview`/`affectedRequirementIds` and records `downstreamArtifactStatus.acknowledgedPrdRevision`.
- Task generation opens `TaskGenerationReviewDialog` while unresolved meaningful drift is unacknowledged; the user may review affected criteria or continue deliberately. Incomplete coverage is visible but non-blocking.

## AC assistant and proposals

`AcAssistantRequest` carries `project`, `workspace`, `projectId`, `artifactId`, `baseAcRevision`, `sourcePrdRevision`, `sourceFeatureRevision`, `instruction`, optional selected criterion/feature IDs, quick/contextual action, `selectedContext`, `planTier`, `signal`, `delayMs`, and `simulateOutcome`. Responses are `informational` or `proposal`.

- Mock service supports coverage, edge cases, clarity, validation, contextual edits, unsupported/insufficient-usage/offline failures, cancellation, and late-result protection.
- Proposals are structured `AcProposal` records with status `ready | outdated | applying | applied | discarded | apply-failed`, `baseRevision`, source revisions, and `AcChange[]`.
- `computeAcDiff` represents add/modify/remove with field-level before/after values, including source-reference and feature-association changes.
- `validateAcProposal` rejects duplicate IDs/display IDs, missing targets, cross-project refs, contradictory add/remove/modify, invalid fields, and obsolete base revisions. Apply commits only validated results, writes an `ai-assisted` version, and marks other ready proposals `outdated`. Failed apply marks `apply-failed` without mutating criteria and allows retry.
- Showing a proposal never commits it; discard and close leave canonical data unchanged.

## Version History and recovery

- `AcHistoryPanel` lists generated/manual/ai-assisted/restored versions. Selecting a version shows a read-only banner and read-only criterion preview; `Compare with current` uses `compareVersionWithCurrent` structured diff; restore requires confirmation.
- Restoration validates the selected version, preserves the current artifact in history, revalidates identities against the current project, invalidates obsolete proposals, and leaves older versions intact.
- Recovery states cover empty artifact, module/GWT-shaped loading skeleton, partial generation with missing modules, PRD load failure, and save failure with a distinct retry operation. Generation cancellation and retry preserve project data.

## Export and synchronization

- Per-criterion copy writes Markdown only after `navigator.clipboard.writeText` succeeds; failure shows an export fallback notice.
- Artifact export serializes all committed criteria grouped by module, including additional conditions, source references, unresolved links, and `AC-###` labels. Filename uses `createAcFilename` with slug normalization and a 60-character cap.
- Dashboard `acceptancePreview` and `downstreamArtifactStatus` are refreshed by `saveAcWorkspace` and `saveTaskGenerationResult`.

## Responsive adaptations

Responsive behavior is inherited from the reused Main Workspace shell: rail hidden below `md`, drawer panels with scrim below `lg`, mobile bottom navigation, compact artifact-tab labels below `lg`, and adaptive topbar controls. AC cards use bounded widths and stack their metadata. Real viewport parity is browser-verified in F26, not claimed here.

## Source inconsistencies and resolutions

- The prompt references 28 FigCraft frames; the local archive was used as the semantic source for states, copy, hierarchy, and artwork placement. Pixel-perfect frame parity is F26 scope.
- No real AI provider, backend, production accounting, or durable job system exists; all services are deterministic local mocks as required.
- Historical preview exposes structured criterion snapshots, not reconstructed PRD document history.
- Changed-source review conservatively lists affected criteria from revision/reference metadata; it does not claim semantic diff analysis.
- Markdown download depends on browser `URL.createObjectURL`; clipboard copy depends on a secure clipboard context.

## Downstream Tasks metadata and F16 prerequisites

- `DownstreamArtifactStatus` tracks `acNeedsReview`, `tasksNeedsReview`, `affectedRequirementIds`, `lastAcSyncedPrdRevision`, `lastTasksSyncedAcRevision`, and `acknowledgedPrdRevision`.
- Available F16 contracts: `src/schemas/task.ts` (`TaskSeed`, `TaskGenerationResult`, `TaskImplementationStatus`), `src/features/ac/domain/task-seed.ts` (`generateTaskSeed`, `validateTaskGenerationResult`), `src/services/task-generation.ts` (`TaskGenerationRequest`, `TaskGenerationService`, `TaskGenerationError`), `src/services/mock/task-generation.ts`, `ProjectRecord.taskGenerationResult`, and `saveTaskGenerationResult` in the project service.
- Input snapshot captures project ID, confirmed PRD revision, committed AC revision, feature hierarchy revision, and stack revision; pending saves are flushed; unaccepted proposals are excluded; duplicate operations are blocked; existing task artifacts are never overwritten.
- Validation enforces unique task IDs/display IDs, existing prerequisite references, no self-dependency, no duplicate prerequisites, and no cycles.
- Initial task status is always `To do`. No implementation progress is fabricated.
- Actual Task Workspace, canvas, React Flow rendering, Dagre layout, task list, inspectors, Kanban, dependency management, progress tracking, and regeneration/reconciliation remain F16 scope.

## Quality results

- `pnpm check`: passed — `tsc --noEmit` 0 errors, `oxlint` 0 issues, `oxfmt --check` clean, `vitest run` 31 files / 139 tests passed.
- One earlier full-suite run hit the pre-existing 5 s timeout in `tests/unit/prd-workspace-and-ac.test.tsx:183`; that file passed in isolation (2/2), and the subsequent full `pnpm check` passed. No F15 test failed.
- F15 coverage includes `ac-conformance.test.ts` (8 tests), `ac-task-generation.test.ts` (5 tests), plus the existing AC domain, service, UI, and PRD-to-AC handoff tests.
- `pnpm build`: passed; client, SSR, and Nitro output generated under `.output/` (`ac-63DSZYZZ.js` client chunk and `ac-BnCu8DAA.js` SSR chunk). Non-fatal warnings only: chunks over 500 kB and the React compiler `"use no memo"` module directive.

## Unresolved limitations and browser-dependent cases

Genuine limitations: deterministic mock AI/generation only; no semantic source-impact analysis; no PRD text history reconstruction; no actual Task Workspace; no cross-device persistence outside the mock project library.

F26 owns browser-dependent verification: all 28 Light/Dark frames, tablet/mobile reflow, real clipboard/download behavior, focus/keyboard interaction, overlays, and visual parity against the FigCraft archive.

No blocker prevents the F16 handoff.

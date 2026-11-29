# F16 — Task Workspace implementation handoff

Status: implemented; `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (179/179), and `pnpm build` pass. Physical browser and device QA remains F26.

## Workspace route and view contract

- Route: `/projects/$projectId/tasks` → `TaskWorkspacePage` (`src/features/tasks/task-workspace-page.tsx`).
- Active artifacts: PRD / Acceptance Criteria / Tasks; active artifact is Tasks.
- Three views share one canonical `TaskWorkspaceState.tasks` collection:
  - `canvas` — React Flow dependency graph.
  - `list` — table ordered by deterministic topological sort.
  - `kanban` — four status columns, drag-and-drop plus accessible status controls.
- `activeView`, `selectedTaskId`, `search`, `filters`, `positions`, and `viewport` live in the same project-owned artifact; switching views never clones tasks.
- Reused shell: `WorkspaceLayout`, `WorkspaceTopbar`, `WorkspaceRail`, `ArtifactTabs`, shared buttons/dialogs/dropdowns. No second workspace shell.

## FigCraft coverage

Source: `design/figcraft/user.figcraft`, page `07 · Task Workspace`, page ID `43089`. 14 Light + 14 Dark frames were accounted for.

| Source frame                      | Light |  Dark |
| --------------------------------- | ----: | ----: |
| Canvas / Default                  | 43090 | 61849 |
| Canvas / Selected Task            | 43285 | 62044 |
| Canvas / AI Assistant Open        | 43513 | 62272 |
| List / Default                    | 43725 | 62484 |
| List / Selected Task              | 43833 | 62592 |
| Kanban / Initial                  | 43975 | 62733 |
| Kanban / Active Implementation    | 44069 | 62827 |
| Kanban / Selected Task            | 44188 | 62946 |
| Kanban / All Tasks Done           | 44341 | 63099 |
| Implementation Dropdown           | 44436 | 63194 |
| Context Menu, CLI Sync & Recovery | 44645 | 63402 |
| Graph Diff Preview / Revised      | 44700 | 63457 |
| Tablet                            | 44764 | 63521 |
| Mobile Kanban                     | 44832 | 63589 |

Reusable components: 42952 (component sheet), 42956/42968/42980/42992/43004/43016 (task-node states), 43031 (implementation dropdown), 43043 (task context menu), 43064 (Kanban card), 43070 (Add Prerequisite dialog). F17 source references: 44903, 44904, 44954, 45002, 45049, 45085, 45120, 45168, 45216, 45264, 45294, 45312.

Runtime adaptations: fluid viewport instead of 1440 × 900 artboards; text status indicators and explicit Actions menu instead of decorative dots or ellipses; dotted canvas grid retained as functional spatial grid; assistant placeholder corrected to "Ask anything about these tasks...". Sample counts in Canvas/List (12 stated, 9 drawn) and active Kanban (omitted cards) were treated as illustrative, not as missing task data.

## Canonical schema and IDs

- `src/schemas/task.ts` extends the F15 `TaskSeed`/`TaskGenerationResult` contract with `ImplementationTask` and `TaskWorkspaceState` (Zod + inferred types).
- Task record: stable internal `id`, display `displayId`, `projectId`, objective (`description`), `implementationScope`, `verificationRequirements`, `groupId`, feature/PRD/AC source references, `prerequisiteTaskIds`, `order`, `status`, `reviewState`, `lastStatusUpdate`, and timestamps.
- IDs: `allocateTaskIdentities` skips existing internal/display IDs and allocates `task_NNN` / `T-NNN` from `nextDisplayNumber`. Replaced split IDs are never reused.
- Initialization: `initializeTaskWorkspace` converts the F15 generation result once, derives `nextDisplayNumber` from existing display IDs, preserves the source revision fingerprint, and computes an initial Dagre layout when positions are absent. `normalizeTaskWorkspace` repairs stored state, recovers missing positions, and preserves user-authored content.
- Groups from F14/F15: `foundation`, `core-services`, `features`, `verification`; group labels are presentation-only and excluded from task counts and graph edges.

## Dependency graph

- Canonical relationship: `prerequisiteTaskIds` on the dependent task. Edges are always prerequisite → dependent; no separate edge collection.
- `dependency-validation.ts` rejects duplicate internal/display IDs, cross-project IDs, self-dependencies, duplicate dependencies, missing prerequisites, and cycles. `wouldCreateCycle` and `getInvalidPrerequisiteChoices` block invalid choices before commit. Every committed graph mutation revalidates the complete graph.
- `topological-order.ts` uses deterministic Kahn traversal with group/order metadata as tie-breaker. List uses `computeRecommendedOrder`; when unresolved tasks remain it labels the view "Dependency repair required" and does not present the leftovers as a valid order. Status changes do not reorder the plan.
- React Flow custom node (`task-node.tsx`) renders display ID, explicit Actions trigger, title, group, prerequisite/dependent summary, status text, and Needs Review independently of status. Edges are derived from canonical prerequisites; pan, zoom, selection, connection, deletion, minimap, controls, and the full source-ordered context menu are local to the Canvas; the saved viewport is restored on remount. Normal wheel/trackpad scroll pans, zoom is via pinch or the zoom activation key, and compact Select/Pan/Add controls are present.
- Dagre (`canvas/dagre-layout.ts`): `rankdir: LR`, `nodesep: 40`, `ranksep: 76`, margin 40; node dimensions from `measureTaskNode`; center → top-left conversion in `dagreCenterToTopLeft`. Invalid graphs return `ok: false` and preserve previous positions. Phase anchors are visual only.

## Task management and review

- `task-commands.ts` owns add, edit, prerequisites, dependency add/remove, duplicate, split, delete, status, review acknowledgment, positions, CLI events, and proposal application. Views and context menus call the store's `runCommand` instead of implementing competing mutations.
- Duplicate: distinct identity, copied incoming prerequisites, no false Done inheritance, no outgoing edges redirected to the copy.
- Split: manual `TaskSplitDialog` defines two or more titled replacements with objective, scope, and verification. Sequential default rewires original prerequisites → first → … → last → original dependents; the explicit Independent arrangement keeps every replacement on the original prerequisite set. New replacements start To do; original IDs and positions are not reused; source references are inherited. The AI assistant remains a separate proposal path.
- Delete: the confirmation computes the target and its direct dependents before deletion; on confirm it removes only the target and incident edges, marks affected dependents for review, and preserves unrelated tasks/progress. Dependent-aware warnings are not rerouted into the Done-override dialog.
- Prerequisite dialog shows unavailable choices with concise reasons (self, cycle) instead of silently hiding them; it validates the complete proposed set before applying. Cancel leaves the graph unchanged.
- Dependency warning: setting Done with unfinished prerequisites returns a warning and preserves the current status. Deliberate override (`acknowledgeWarning: true`) commits Done and records the unfinished prerequisite IDs in `reviewState.reasons`. Prerequisites are never auto-completed.
- Four statuses only: To do / In progress / In review / Done. Needs Review is `reviewState.required`, independent of status; a task may be Done and require review. Progress uses committed statuses only; empty plan = 0%.
- `markRequirementsChanged` marks affected tasks for review without changing status, progress, or last status update. `syncTaskSourceRevisions` updates the task artifact's PRD/AC/feature/stack fingerprint from current project artifacts; pending proposals created against older source revisions are rejected on apply.
- Related requirement references use stable IDs: PRD requirements open the PRD with `section` search, acceptance criteria open the AC route with `criterion` search, and feature references open the Feature Canvas artifact. Missing references remain visible for review.

## Search, filters, assistant, and proposals

- `getVisibleTasks` applies free-text search across IDs, titles, objectives, groups and their labels, feature IDs, scope, verification, source references, and prerequisite display IDs, plus status/group/needs-review/unfinished-prerequisite filters. Filtering is presentation-only and never creates orphan edges or changes progress.
- Task Assistant (`services/mock/task-assistant.ts`) is task-scoped: project/artifact/revision validation, selected task context, split proposal or informational reply, cancellation, offline/failed/insufficient-usage outcomes, and explicit retry/top-up actions. It never mutates tasks directly. Limited usage keeps manual editing, layout, Kanban, export, and Undo available.
- Proposals are stored separately from live tasks. `buildSplitProposal`, `computeGraphReview`, `computeTaskDetailsDiff`, `validateTaskPlanProposal`, and `applyProposalChanges` share the same validation transaction. Apply is rejected on stale base/source revision, cross-project identity, cancellation, failure, or invalid graph; unrelated newer status updates and provenance are preserved. Review exposes Graph changes / Task details tabs (and Before/After labels); Discard/close never applies.

## CLI prototype and history

- `services/cli-progress.ts` defines the mock boundary; `services/mock/cli-progress.ts` emits controlled events only. No transport, executable, token, repository access, or backend is involved.
- `applyCliProgressEvent` rejects cross-project events, unknown tasks, unsupported status (schema), duplicate event IDs, and obsolete/non-positive sequences. Accepted events update status/provenance, expose an incoming notice, and mark review when Done was reported with unfinished prerequisites. Manual updates remain distinguishable via `lastStatusUpdate.source`. Dismissing the incoming notice clears it in the canonical artifact, so it is not re-shown on every visit.
- Synchronization failure sets `cli.status = 'failed'` and a failure message; current tasks and progress are preserved, a workspace banner exposes the failure, and "Reconnect CLI" navigates to the F17 boundary. Manual Kanban remains available.
- Undo is the only visible history control; redo remains an internal/keyboard capability and no extra toolbar control is shown. Undo/redo (`domain/task-history.ts`) records semantic, presentation, and progress snapshots at operation boundaries, not pointer deltas. Planning/layout undo reconciles newer status/provenance for tasks that still exist; presentation undo only restores positions. Status-event history is separate from planning Undo. Version history is immutable and read-only; restoration is not auto-applied.

## Persistence and handoff contract

- `useSaveTaskWorkspaceMutation` persists `taskWorkspaceState` through the existing canonical project service under the owning project only. Saves are debounced at commit boundaries; view selection, search, filters, and completed viewport movement commit presentation state, while drag pixels do not. `markSaving`, `markSaved`, `markSaveError`, and retry expose the real lifecycle; the initialization identity is the generation operation, so background refetches do not reset the working graph.
- Empty artifacts expose both the F15 acceptance-criteria generation path and manual Add task, which creates an empty canonical workspace on demand instead of auto-generating tasks.
- Requirement changes from `downstreamArtifactStatus` mark affected tasks for review before save; `acknowledgeReview` is only sent when no task still requires review.
- Saves carry `expectedUpdatedAt`; a stale callback prepared before a newer accepted update is rejected instead of overwriting newer progress. A conflict refetches the project so the next retry uses the current baseline. Deleted or archived projects also reject stale saves.
- `implementation-readiness.ts`:
  - `getImplementationReadiness` checks actual project identity, confirmed discovery, selected stack, PRD, AC, a valid non-empty task plan, and resolved/acknowledged review metadata. It deliberately does **not** require Done tasks.
  - `getExportAvailability` remains true whenever any real planning artifact exists, including partial plans; no CLI connection is required.
- Implementation dropdown (topbar, all views): "Implement with AI — Set up CLI and copy the project prompt." and "Export project — Download planning files." with a separator. Incomplete plans show "Complete task plan before copying project prompt." and disable the two AI actions; Export stays enabled.
- F17 read model: `buildF17HandoffModel(project, workspace)` in `domain/f17-handoff.ts` exposes project identity, confirmed discovery, selected stack, feature hierarchy, PRD, AC, dependency-ordered tasks with prerequisites, status, review info, last status update, progress snapshot, source revisions, readiness, and mock CLI metadata.
- F17 later replaced the temporary navigation boundary at `/projects/$projectId/implement` and `/projects/$projectId/export`; see `docs/frontend/F17-handoff.md`.

## Responsive, appearance, accessibility, and anti-slop

- Desktop shell uses existing 50px topbar/rail and fluid regions; inspector 340px and assistant 296px are reference widths, not fixed app dimensions.
- Tablet keeps navigation tabs and collapses secondary panels; mobile uses the explicit Actions menu, mobile artifact tab row, horizontally scrollable Kanban columns, and single-column Canvas/List/inspector stacking.
- Existing light/dark tokens are reused; React Flow chrome is themed from tokens in `src/styles/app.css`. No hardcoded task colors or neon edges.
- React Flow and Dagre are scoped to a lazy `task-canvas` chunk; List/Kanban do not mount or eagerly import the canvas.
- Status is text, not color alone; semantic table roles for List headers/rows/cells, labelled canvas nodes with explicit Actions, keyboard-operable actions/dialogs, status alternatives to dragging, focus rings, and reduced-motion-friendly transitions are used. ZERO DOTS: no decorative dots, ellipses, or three-dot loading animations.
- Excluded by design: per-task prompts, code execution, generated implementation code, fake CLI logs/progress, assignees/priorities/estimates, sprint features, extra statuses, and new canonical databases.

## Verification status and limitations

Verified locally:

- `pnpm typecheck` (`tsc --noEmit`) — clean, no errors.
- `pnpm lint` (`oxlint`) — clean, no warnings or errors.
- `pnpm format:check` (`oxfmt`) — clean.
- `pnpm test` (`vitest run`) — 33 test files, 179 tests passed, including 40 new F16 domain/persistence/handoff tests.
- `pnpm build` — client, SSR, and Nitro builds succeeded; F17 boundary and lazy canvas chunks were emitted.

Not yet verified in F16 (assigned to F26 unless noted):

- Real trackpad two-finger pan, pinch/Ctrl+Scroll, manual node movement, canvas search/focus, auto layout, minimap, inspector resizing, dependency selection, Kanban drag-and-drop, keyboard status change, view/theme switching, tablet board navigation, mobile status changes, proposal review, implementation dropdown, and physical device layouts. No pixel-perfect parity or FPS claim is made.
- Full F17 Implement with AI page, prompt generation, artifact selection/download, ZIP, real CLI, backend sync, billing, and production auth are intentionally out of scope.
- Mock generators and providers are deterministic prototypes; no real AI provider or usage deduction is performed.

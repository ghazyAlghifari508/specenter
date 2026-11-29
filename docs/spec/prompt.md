# F16 — Task Workspace, Interactive Dependency Canvas, Dagre Layout, Task List, Kanban & Implementation Progress

## 1. Objective

Implement Specenter's complete Task Workspace using the latest approved FigCraft designs.

Continue directly from the implementation-task generation handoff established during F15.

This task completes the core software-planning workspace by connecting confirmed project requirements to an actionable implementation plan.

Implement:

- Shared Main Workspace integration.
- Canvas, List, and Kanban views.
- One canonical project-owned task collection.
- React Flow dependency canvas.
- Dagre-based automatic dependency layout.
- Implementation phase grouping.
- Directed prerequisite relationships.
- Dependency validation and cycle prevention.
- Recommended implementation order.
- Task selection and shared Task Details inspector.
- Manual task creation and editing.
- Task duplication, splitting, and deletion.
- Prerequisite selection and editing.
- Search and filtering.
- Canvas Undo and appropriate task mutation recovery.
- Four implementation statuses.
- Manual Kanban status management.
- Implementation progress calculation.
- Separate requirement-review state.
- Dependency warnings.
- Task-specific AI Assistant.
- Graph changes and Task details proposal review.
- Safe proposal application and discard.
- Project-owned task persistence.
- Simulated CLI progress-event ingestion.
- CLI synchronization failure and recovery presentation.
- Implementation dropdown.
- Project-level handoff to Implement with AI and Export Project in F17.
- Desktop, Tablet, Mobile, Light, and Dark appearances.

This must be an operational frontend implementation.

Do not substitute static dependency diagrams, hardcoded Kanban columns, decorative graph controls, or fake progress counters for actual functionality.

All AI operations and CLI synchronization scenarios remain deterministic frontend simulations.

Do not implement a real CLI, execute coding agents, connect to a user's local repository, integrate actual AI providers, or introduce production backend infrastructure.

## 2. Inspect the existing repository

Before modifying the application, inspect the actual working directory and relevant implementation handoffs.

Read:

```text
design/figcraft/user.figcraft

docs/frontend/figcraft-manifest.json
docs/frontend/design-system.md
docs/frontend/F02-handoff.md
docs/frontend/F05-handoff.md
docs/frontend/F10-handoff.md
docs/frontend/F11-handoff.md
docs/frontend/F12-handoff.md
docs/frontend/F13-handoff.md
docs/frontend/F14-handoff.md
docs/frontend/F15-handoff.md

docs/architecture/architecture.md
docs/architecture/dependency-baseline.md
docs/architecture/implementation-boundaries.md

docs/spec/DESIGN.md

src/routes/
src/components/
src/features/
src/services/
src/schemas/
src/stores/
src/styles/
src/lib/

package.json
pnpm-lock.yaml
```

Use actual repository paths where they differ from these suggested locations.

Identify:

- Canonical project service.
- Stable project identity and ownership conventions.
- Existing Main Workspace shell.
- Project navigation and artifact availability.
- Actual selected technology stack.
- Canonical Feature Canvas hierarchy.
- Current PRD content and stable requirement references.
- Current Acceptance Criteria artifact and stable criterion identifiers.
- F15 task-generation result and source revision metadata.
- Existing React Flow integration from F13.
- Existing canvas interaction utilities.
- Existing Zustand store conventions.
- Existing persistence and revision handling.
- Existing assistant, proposal, and history architecture.
- Existing downstream review metadata.
- Existing conditional AI usage contract.
- Installed Dagre and React Flow versions.

Do not rebuild previous phases.

Do not introduce a new project database, authentication system, theme provider, or general-purpose AI chatbot.

Preserve unrelated changes and original FigCraft archives.

If an essential prerequisite is missing, implement only the smallest compatible addition required by F16.

Document that addition rather than using it as a reason to refactor unrelated completed functionality.

## 3. Authoritative FigCraft references

Primary source:

```text
design/figcraft/user.figcraft

07 · Task Workspace
Page ID: 43089
```

The inspected archive contains 14 Light and 14 Dark top-level frames.

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| Canvas / Default | 43090 | 61849 | 1440 × 900 |
| Canvas / Selected Task | 43285 | 62044 | 1440 × 900 |
| Canvas / AI Assistant Open | 43513 | 62272 | 1440 × 900 |
| List / Default | 43725 | 62484 | 1440 × 900 |
| List / Selected Task | 43833 | 62592 | 1440 × 900 |
| Kanban / Initial | 43975 | 62733 | 1440 × 900 |
| Kanban / Active Implementation | 44069 | 62827 | 1440 × 900 |
| Kanban / Selected Task | 44188 | 62946 | 1440 × 900 |
| Kanban / All Tasks Done | 44341 | 63099 | 1440 × 900 |
| Implementation Dropdown | 44436 | 63194 | 1440 × 900 |
| Context Menu, CLI Sync & Recovery | 44645 | 63402 | 1720 × 414 |
| Graph Diff Preview / Revised | 44700 | 63457 | 1440 × 900 |
| Tablet | 44764 | 63521 | 768 × 1024 |
| Mobile Kanban | 44832 | 63589 | 390 × 844 |

### Reusable components

```text
42952 — 16 · Task Workspace Revised Components (P14)

42956 — Task Node / To do
42968 — Task Node / Selected
42980 — Task Node / In progress
42992 — Task Node / In review
43004 — Task Node / Done
43016 — Task Node / Needs Review

43031 — Implementation Dropdown
43043 — Task Context Menu
43064 — Kanban Card
43070 — Add Prerequisite Dialog
```

Inspect actual visible characters, component instances, source geometry, theme-specific values, connector treatment, and overrides.

If a newer owner-approved revision exists, resolve its equivalent references.

Do not implement reference sheets as standalone routes.

Do not use artboard heights as fixed CSS application heights.

## 4. Source interpretation and conflicts

Resolve the following source details deliberately.

### Revised design takes precedence

The reusable component section explicitly states:

"No Per-Task Prompts"

Therefore:

- No Generate prompt action on individual tasks.
- No Copy task prompt action.
- No Run task with AI action.
- No per-task coding-agent execution.
- No separate implementation prompt generated for every task.

Implement with AI is a project-level operation.

Edit with AI remains available because it modifies the planning task through a reviewed proposal, not because it executes the task.

Do not confuse these two AI interaction types.

### Incorrect assistant placeholder

The Task Assistant source contains inherited wording:

"Ask anything about this PRD..."

Correct only the artifact-specific wording:

"Ask anything about these tasks..."

Do not redesign the entire Assistant.

### ZERO DOTS

The source contains ellipsis triggers, middle-dot separators, and circle-like status symbols.

Apply the later global ZERO DOTS requirement.

Replace prohibited decorative menus and separators with the existing approved explicit Actions treatment and dash separators.

Preserve meaningful status semantics using the approved text, checkmark, and functional icon treatments.

The dotted canvas grid is a functional spatial grid and must remain.

Do not remove legitimate graph connection handles or meaningful selection indicators.

### Inconsistent sample counts

The Canvas and List examples display twelve tasks while depicting only nine task records.

The active Kanban displays counts of five To do, two In progress, one In review, and four Done, but several cards are omitted from the illustrated viewport.

These are representative designs, not complete task datasets.

Do not invent missing task definitions or dependencies and claim they were extracted from FigCraft.

Derive actual counts, task positions, implementation order, and progress from the canonical task artifact.

### Status versus review state

Needs review is not a fifth implementation status.

A task can be Done and simultaneously require review because its source requirements changed.

Keep those concepts separate throughout the domain model, inspector, Canvas, List, Kanban, and progress calculation.

## 5. Technology constraints

Continue using:

- TanStack Start.
- TanStack Router.
- React and TypeScript.
- Tailwind CSS v4.
- Base UI.
- Lucide React.
- TanStack Query.
- Zustand.
- Zod.
- React Flow through `@xyflow/react`.
- Dagre through `@dagrejs/dagre`.
- Existing self-hosted Geist fonts.
- Existing appearance mechanism.
- Existing Vitest, Oxlint, and Oxfmt tooling.

Use React Flow for rendering and interaction.

Use Dagre for Task Canvas dependency layout.

Do not replace Dagre with ELK simply because ELK was already used during F13.

Feature Canvas and Task Canvas have different graph requirements.

### Documentation verification

Consult Context7 for the installed-version APIs relevant to:

- React Flow custom nodes and edges.
- Controlled graph updates.
- Connection validation.
- Node measurement.
- Viewport operations.
- Pan, zoom, and selection behavior.
- Dagre graph construction.
- Dagre rank direction and spacing configuration.
- Dagre layout output coordinates.
- Zustand scoped stores.
- TanStack Router artifact navigation.
- TanStack Query persistence and mutation behavior.

Verify APIs against actual installed package definitions.

If Context7 is unavailable, use official documentation and installed-package inspection.

Do not assume API compatibility across library versions.

Do not unnecessarily upgrade dependencies.

Do not install another canvas engine, graph database, UI library, or state-management framework.

If Kanban drag-and-drop requires a small additional library that is not already available, justify it through actual interaction and accessibility requirements, verify compatibility, and document the addition.

Prefer existing dependencies and native browser capabilities where sufficient.

---

# Part A — Shared Workspace & Canonical Task Domain

## 6. Main Workspace integration

Reuse the Main Workspace created during F14.

The active artifact is Tasks.

Conceptual architecture:

```text
Main Workspace
├── Global project topbar
├── PRD / Acceptance Criteria / Tasks navigation
├── Left navigation rail
├── Optional secondary panel
└── Task Workspace
    ├── Canvas
    ├── List
    ├── Kanban
    └── Shared Task Details inspector
```

Use the actual route convention established during previous phases.

An illustrative destination:

```text
/projects/$projectId/tasks
```

The active view may use validated route search state or an existing persisted workspace preference.

Do not create a separate task collection for each route or view.

Canvas, List, and Kanban are three representations of the same artifact.

Direct navigation must resolve actual existing project-owned task data.

Opening the Tasks route must not automatically generate tasks.

Missing, deleted, archived, or otherwise unavailable projects must respect the existing project lifecycle.

Do not resurrect a deleted project from stale task data.

## 7. Global topbar

Use:

```text
43091 — Global Topbar
43105 — Implementation action
```

Reference height: 50px.

Preserve:

- Specenter brand.
- Current project name.
- Existing project dropdown.
- PRD tab.
- Acceptance Criteria tab.
- Tasks tab.
- Implementation dropdown.

The active artifact is Tasks.

Use the actual project name.

Do not retain the PRD-specific Generate AC action or the AC-specific Generate tasks action as the main action for an already generated Task Workspace.

The approved replacement is:

"Implementation"

Do not add a separate large Implement with AI button beside the dropdown.

Do not add a Dashboard navbar or unrelated application chrome.

The source Tasks topbar does not display the same explicit Save indicator as the PRD workspace.

Preserve the approved source composition and use the existing compact persistence feedback mechanism for actual save failures or pending work.

Do not imply that persistence is unnecessary merely because this particular topbar omits a save label.

## 8. Workspace navigation rail and secondary panels

Reuse the existing F14 navigation rail.

Reference width: 50px.

Preserve the source-supported access to:

- AI Assistant.
- Project Context.
- Applicable revision/history capability.
- Back to Projects.
- Account and Appearance.

Do not create another general-purpose navigation system.

The Task Assistant is closed by default in the Default Canvas reference.

Opening an existing secondary panel must preserve task data, selected view, and meaningful editing state.

Where a shared history action exists, provide a task-appropriate revision experience based on existing reusable history infrastructure.

The F16 source does not contain a dedicated Task Version History artboard.

Do not invent an elaborate new history design.

Use the smallest coherent task-specific adaptation where needed, and document the inferred runtime treatment.

## 9. Shared Task Workspace toolbar

Use:

```text
43127 — Canvas Toolbar
43762 — List Toolbar
44106 — Kanban Toolbar
```

Reference height: 44px.

Left region:

- Tasks.
- Actual total task count.
- Canvas.
- List.
- Kanban.

Right region:

- Search.
- Filter.
- Undo, where shown in Canvas.
- Auto layout, where shown in Canvas.
- Add task.

Do not show Auto layout as an irrelevant List or Kanban action.

Do not make the task count depend on the number of visible filtered nodes.

The active view control must reflect the actual current view.

Switching views must not regenerate or duplicate tasks.

## 10. Consume the F15 task-generation handoff

Read the existing validated generation result produced by F15.

Validate:

- Project ID.
- Task artifact identity.
- Task record structure.
- Stable task identities.
- Task display identifiers.
- Implementation groups.
- Feature references.
- PRD requirement references.
- Acceptance criterion references.
- Prerequisite relationships.
- Relevant source revision metadata.
- Initial implementation status.

Initialize the canonical Task Workspace only when a valid existing task artifact does not already exist.

Do not reseed tasks after every navigation.

Do not replace user-edited tasks with the original generation fixture.

Do not initialize all newly generated projects with a mixture of Done, In progress, and In review statuses.

Newly generated tasks begin in To do unless actual persisted implementation history establishes otherwise.

The source mixed-status Canvas is an example of a project already in implementation.

## 11. Canonical task model

Extend the existing F15 contract minimally.

A suitable conceptual model:

```ts
type ImplementationStatus =
  | 'todo'
  | 'in-progress'
  | 'in-review'
  | 'done'

type ImplementationTask = {
  id: string
  displayId: string
  projectId: string
  groupId: string
  title: string
  objective: string
  implementationScope: string[]
  verificationRequirements: string[]

  featureIds: string[]
  sourceRequirementIds: string[]
  sourceCriterionIds: string[]
  prerequisiteTaskIds: string[]

  status: ImplementationStatus

  reviewState: {
    required: boolean
    reasons: string[]
  }

  order: number

  lastStatusUpdate?: {
    source: 'manual' | 'cli'
    updatedAt: string
  }
}
```

Adapt the actual types to the existing repository.

Do not create speculative production database schemas.

Do not introduce redundant fields solely because they appeared in this illustrative model.

### Separate state responsibilities

Semantic task data includes:

- Objective.
- Implementation scope.
- Verification requirements.
- Source relationships.
- Prerequisite relationships.
- Implementation group.

Progress data includes:

- Implementation status.
- Last status update.
- Relevant status-update provenance.

Presentation data includes:

- Canvas positions.
- Viewport.
- Selected task.
- Active view.
- Search.
- Filters.
- Kanban ordering.
- Open menus and panels.

Do not treat ordinary viewport movement as a requirement revision.

Do not treat implementation status updates as rewritten requirements.

Preserve sufficient revision information for planning changes, progress updates, and future F17 export.

## 12. Stable IDs

The source uses task display IDs such as:

```text
T-001
T-006
T-009
T-012
T-013
T-014
```

Use stable internal IDs and unique display identifiers.

Requirements:

- Rename preserves identity.
- Edit preserves identity.
- Moving between Kanban columns preserves identity.
- Updating status through CLI preserves identity.
- Changing prerequisite relationships preserves identity.
- Duplicating creates a new identity.
- Splitting creates new identities for replacement tasks.
- Undo restores original identities where applicable.
- Version restoration preserves historical task references.

Do not derive task IDs from array positions, topological order, column order, or current task count.

Do not renumber all tasks after deleting one.

A deleted task identifier must not be accidentally reassigned to another task that could receive an older CLI progress update.

Use a project-owned monotonic allocation policy or an equivalent safe existing convention.

## 13. Implementation groups

The source Default Canvas defines four example planning groups:

```text
01 — Foundation
02 — Core services
03 — Product features
04 — Verification
```

These are implementation phases, not Kanban statuses.

Keep group assignment distinct from status.

A task can belong to Foundation while its implementation status is Done.

A task can belong to Product features while its status is In progress.

Render actual groups derived from the F15 generation result.

Do not require every user project to have exactly four groups.

Do not assume authentication, database configuration, a web UI, or deployment work is required for every software project.

The planned project's technologies and requirements determine its applicable task content.

Do not confuse the planned project's stack with Specenter's internal application dependencies.

## 14. Source-backed Fintrack task inventory

The actual Default Canvas and List references contain the following task records.

| ID | Title | Prerequisites shown |
|---|---|---|
| T-001 | Initialize project | None |
| T-002 | Set up design system | T-001 |
| T-003 | Configure authentication | T-001 |
| T-004 | Create financial data models | T-001 |
| T-005 | Build application shell | T-002 |
| T-006 | Implement transaction recording | T-003, T-004, T-005 |
| T-007 | Implement transaction history | T-006 |
| T-009 | Implement monthly budgets | T-004 |
| T-011 | Verify authorization & isolation | T-003, T-009 |

Additional Kanban examples show:

- T-008 — Implement transaction categories.
- T-010 — Implement financial reports.
- T-012 — Verify acceptance scenarios.

The reference does not provide a complete prerequisite inventory for these additional task records.

Use actual valid F15 seed data.

Do not fabricate missing dependencies and describe them as source-extracted.

### Source dependency inconsistency

The reusable Needs Review node for T-009 shows two prerequisites, whereas the Default Canvas and List show T-004 as its prerequisite.

Treat the reusable state sample and main screen as independent examples.

Runtime prerequisite labels must derive from the actual canonical dependency collection.

The displayed prerequisite count, rendered graph edges, inspector list, and recommended implementation order must agree.

---

# Part B — Dependency Graph

## 15. Canonical dependency representation

The Task Canvas is a directed acyclic graph.

A prerequisite edge has this direction:

```text
Prerequisite task → Dependent task
```

Example:

```text
T-003 Configure authentication ──┐
                                │
T-004 Create data models ────────┼──→ T-006 Transaction recording
                                │
T-005 Build application shell ───┘
```

A task may have:

- Zero prerequisites.
- One prerequisite.
- Multiple prerequisites.
- Zero dependent tasks.
- Multiple dependent tasks.

Do not reuse the Feature Canvas parent-child hierarchy model.

Do not require exactly one parent per task.

Do not add an artificial root task solely because Feature Canvas has a root project node.

Do not treat the visual implementation group as a prerequisite relationship.

### Canonical relationships

Keep one authoritative dependency representation.

For example, store prerequisiteTaskIds on task records and derive React Flow edges from them.

Alternatively, preserve an existing canonical dependency collection if F15 already established one.

Do not maintain independently mutable edge arrays and prerequisite arrays that can disagree.

## 16. Dependency invariants

Every committed graph mutation must preserve:

- Unique task IDs.
- Valid same-project task references.
- No self-dependencies.
- No duplicate edges.
- No references to missing tasks.
- No cyclic prerequisite relationships.

A graph may contain multiple independent starting tasks.

Disconnected valid components are permitted.

Do not force every task to depend on the first task.

### Cycle example

If the graph contains:

```text
A → B → C
```

Adding:

```text
C → A
```

creates a cycle and must be rejected.

Adding another valid independent prerequisite does not create a cycle merely because a task already has a prerequisite.

Validate the entire proposed next graph before committing.

Use a deterministic cycle detector, such as depth-first traversal or Kahn's algorithm.

A graph library may assist with layout, but layout success is not proof of dependency validity.

Dagre must not be used as the sole cycle-validation mechanism.

## 17. Central task commands

Keep task mutations behind one coherent domain boundary.

Illustrative commands:

```text
addTask
updateTask
duplicateTask
splitTask
deleteTask
setTaskPrerequisites
addDependency
removeDependency
setTaskStatus
reviewTask
applyTaskProposal
commitTaskPositions
applyAutoLayout
```

Adapt names to repository conventions.

Every applicable command must:

- Resolve actual current task IDs.
- Validate the intended change.
- Preserve unrelated records.
- Produce a coherent next artifact.
- Update relevant revision metadata.
- Schedule or perform persistence.
- Update shared project read models.

Do not implement separate conflicting task mutations inside Canvas, List, Kanban, inspector, and context-menu components.

---

# Part C — React Flow Task Canvas

## 18. Canvas layout and geometry

Use:

```text
43090 — Canvas / Default
43285 — Canvas / Selected Task
43513 — Canvas / AI Assistant Open

43126 — Default Task Workspace
43127 — Task Workspace Toolbar
43149 — Canvas Viewport
```

Desktop reference:

- Global topbar: 50px.
- Navigation rail: 50px.
- Workspace toolbar: 44px.
- Default workspace: 1390px wide.
- Default Canvas viewport: 1390 × 806px.
- Inspector-open workspace: 1050px wide.
- Inspector: 340px wide.
- Assistant: 296px wide.

Use fluid application sizing.

The canvas must fill the available region beneath its toolbar.

Do not hardcode the viewport to 1390 × 806px.

Ensure React Flow receives a measurable nonzero parent width and height.

Do not create accidental nested document scrolling.

## 19. Custom task node

Use:

```text
42956 — To do
42968 — Selected
42980 — In progress
42992 — In review
43004 — Done
43016 — Needs Review
```

Reusable node reference size: approximately 244 × 115px.

Actual Default Canvas node size: approximately 224 × 108px.

The source node anatomy is:

```text
T-006                         Actions

Implement transaction recording

Transactions — Add transaction

────────────────────────────────────

3 prerequisites                To do
```

Preserve:

- Compact identifier.
- Explicit task action trigger.
- Title.
- Relevant implementation context.
- Divider.
- Prerequisite summary.
- Implementation status.
- Selected treatment.
- Appropriate Needs review indication.

Do not use the generic default React Flow node appearance.

Do not create giant colored status cards.

Do not display unrelated task fields such as assignee avatars, deadlines, story points, or priority scores.

The source does not establish those project-management features.

### Prerequisite summary

Render actual prerequisite information.

Use the source-supported compact forms:

- 0 prerequisites.
- A single task ID.
- A short list of task IDs where suitable.
- A derived prerequisite count.

Long dependency inventories should remain fully accessible through Task Details.

Do not hardcode the same prerequisite count for all nodes.

### Status treatment

Use actual theme-specific source tokens and compact status text.

Do not add a random bright color scheme for each implementation group.

Keep Needs review visually distinguishable from selection and implementation status.

## 20. Graph edges

Use the source edge treatment and actual prerequisite relationships.

Requirements:

- Arrow direction communicates prerequisite to dependent.
- Edges remain attached while nodes move.
- Edges update after dependency editing.
- No orphaned edge remains after task deletion.
- No duplicate edge.
- Selected or focused relationships remain readable.
- Edge contrast is appropriate in both themes.

Do not introduce animated glowing connections.

Do not draw fixed SVG edge paths that ignore actual node coordinates.

Use React Flow-supported edge routing and custom edge treatment where needed.

### Implementation phase labels

The source displays four horizontal implementation-phase headings.

Preserve their role as visual orientation.

Do not convert these headings into extra executable task records.

Do not create invisible dependency edges merely to force group appearance.

Group labels and layout annotations must not be included in:

- Task counts.
- Progress calculation.
- Prerequisite lists.
- Recommended implementation order.
- F17 export as executable tasks.

## 21. Reuse F13 canvas interactions

Reuse genuine shared canvas utilities from F13 where appropriate.

Do not duplicate the complete Feature Canvas implementation.

Preserve the established interaction contract:

| Gesture | Behavior |
|---|---|
| Normal two-finger scroll | Horizontal/vertical pan |
| Pinch | Zoom |
| Ctrl+Scroll | Zoom |
| Select tool | Select and move permitted nodes |
| Pan tool | Move viewport |
| Space + drag | Temporary pan |
| Escape | Dismiss applicable interaction |

Use the installed-version React Flow APIs.

Do not attach competing wheel listeners.

Normal trackpad scrolling must not simultaneously zoom the canvas.

Preserve interaction exclusion for inputs, menus, inspector fields, and scrollable overlays.

Do not hijack ordinary native text-editing shortcuts.

### Floating controls

Use the actual reused source components:

```text
43253 — Floating Toolbar: 40 × 115px
43264 — Zoom Controls: 138 × 34px
43270 — Minimap: 180 × 110px
```

Reuse the existing Select, Pan, and Add control treatment.

Add must open the actual task-creation workflow.

Do not allow it to create unsupported Feature Canvas node types.

### Zoom and minimap

Reuse the validated F13 viewport conventions where applicable.

The displayed zoom percentage must reflect actual scale.

Support:

- Zoom in.
- Zoom out.
- Fit.
- Appropriate percentage selection.
- Zoom to selection where supported by the shared control.
- Actual minimap graph and viewport updates.

Do not hardcode 75%.

The minimap must represent actual current task positions and visible graph bounds.

Do not render a decorative static minimap.

## 22. Manual node positioning

Support spatial dragging of task nodes.

A spatial move changes presentation coordinates only.

It must not:

- Change the task's status.
- Change its implementation group automatically.
- Create a prerequisite.
- Delete a dependency.
- Change implementation order merely because the node was moved visually.

Commit relevant position updates at the end of the drag gesture.

Do not persist every pointer movement.

One meaningful completed drag should create one applicable canvas history operation.

Connectors remain attached during movement.

Restore saved manual positions on reopening the same project.

## 23. Connection interaction

The approved source explicitly provides Add dependency through the task context menu.

That workflow must be fully functional.

Where direct React Flow connection creation is supported by the chosen custom-node interaction design, route it through the same central dependency validator.

Do not enable unrestricted default connections without validating them.

If source-faithful direct edge editing is not available, keep the prerequisite dialog as the authoritative accessible method.

Do not add prominent generic flowchart connection handles that conflict with the approved source.

Document whether dependency creation uses the dialog only or additionally supports direct graph connections.

Moving a task near another task is not a dependency-creation operation.

---

# Part D — Dagre Automatic Layout

## 24. Layout engine ownership

Use `@dagrejs/dagre` for Task Canvas automatic layout.

Dagre calculates graph positions.

React Flow renders the graph and supports interaction.

The canonical domain remains independent of both libraries.

Do not implement Auto layout as a reset to hardcoded Fintrack coordinates.

The algorithm must work for arbitrary valid task graphs.

### Direction

The source uses a left-to-right implementation flow.

Use an appropriate verified Dagre rank direction, typically LR.

Edges should read naturally from prerequisite tasks toward dependent tasks.

Preserve the source visual grouping and phase-label treatment.

Do not force all tasks into exactly four rigid columns when the actual dependencies require a different number of ranks.

Implementation phase and topological depth are separate concepts.

Use a minimal phase-aware positioning or annotation adapter where needed to retain the source visual identity.

Do not change the actual dependency graph simply to achieve a visually regular four-column arrangement.

## 25. Node dimensions and layout coordinates

Build the Dagre graph using actual measured or validated node dimensions.

Do not represent all tasks as arbitrary 100 × 100 rectangles.

Account for:

- Source node dimensions.
- Long wrapped titles.
- Actual available card width.
- Relevant node spacing.
- Rank spacing.
- Disconnected graph components.
- Actual prerequisite edges.

Verify the installed Dagre output-coordinate convention.

If Dagre returns node centers and React Flow expects top-left coordinates, perform the appropriate conversion.

Do not accidentally offset every node by half its width or height.

Do not hardcode coordinates based on the sample artboard.

Ensure ordinary valid graph layouts do not contain overlapping task nodes.

## 26. Auto layout operation

When Auto layout is selected:

1. Resolve the latest valid canonical graph.
2. Capture the relevant graph and presentation revision.
3. Build the Dagre input.
4. Calculate positions.
5. Validate the result.
6. Reject obsolete results.
7. Apply positions coherently.
8. Preserve task identities and prerequisites.
9. Record one undoable layout operation.
10. Persist applicable presentation data.

Do not modify implementation statuses, requirements, or source references.

Do not rerun layout merely because a task changes from To do to In progress.

Do not trigger automatic full-graph layout during every edit.

Prevent duplicate overlapping layout operations.

For large graphs, keep expensive work away from high-frequency rendering paths.

Dagre is synchronous in its ordinary usage; only introduce a client worker if justified by actual workload or existing approved architecture.

Do not create a production server worker for browser graph layout.

Preserve previous positions if layout fails.

## 27. Initial layout and restoration

For a newly generated valid task artifact without positions:

- Calculate initial layout once.
- Establish a coherent viewport.

For an existing saved task artifact:

- Restore existing positions.
- Restore relevant viewport preferences.
- Preserve the user's manual arrangement.

Switching:

```text
Canvas → List → Kanban → Canvas
```

must not unexpectedly rearrange the graph.

Opening or closing the inspector must not rerun Dagre.

If the selected task becomes obscured, use the smallest necessary focus adjustment instead of automatically refitting the entire graph.

---

# Part E — Task List & Recommended Implementation Order

## 28. Task List layout

Use:

```text
43725 — List / Default
43833 — List / Selected Task

43780 — Main List Content, 1020px reference width
43782 — Task List Table
```

Approved heading:

"Recommended implementation order"

Approved columns:

```text
ORDER | TASK | PREREQUISITES | STATUS
```

Preserve:

- Compact table composition.
- Order column.
- Task ID and title.
- Actual prerequisite references.
- Current implementation status.
- Selected-row treatment.
- Shared inspector.

Do not replace the List view with an unrelated generic administrative data table containing unnecessary columns.

Do not add fake dates, assignees, estimated hours, or progress percentages.

## 29. Topological ordering

Recommended implementation order must derive from the dependency graph.

Implement a deterministic topological sort.

Requirements:

- Every prerequisite appears before its dependent in the recommended order.
- Independent tasks receive stable deterministic tie-breaking.
- Actual implementation group and sibling/order metadata may assist tie-breaking.
- Tie-breaking must never violate prerequisite ordering.
- The displayed order number is not the task's stable ID.
- Manual node positioning does not determine implementation order.
- Changing status does not arbitrarily reorder the implementation plan.

Do not sort tasks alphabetically and describe the result as dependency-aware implementation order.

Do not assume ascending display IDs always represent a valid order.

If an invalid persisted dependency graph is recovered, do not produce a misleading successful topological order.

Display the relevant dependency recovery state and preserve affected task information.

## 30. List interaction

Selecting a task opens the same shared Task Details inspector used by Canvas and Kanban.

The selected task ID must remain coherent when switching views.

Prerequisite references should resolve the actual related tasks.

Allow the user to inspect a prerequisite or dependent task without creating another task record.

Use meaningful row and control keyboard accessibility.

Do not nest several interactive controls inside an invalid clickable table row structure.

Search and filters apply to the displayed list but must not mutate the canonical recommended implementation order.

If filtered prerequisites are not visible, their references remain accurate.

---

# Part F — Shared Task Details Inspector

## 31. Inspector composition

Use:

```text
43480 — Canvas Task Inspector
43941 — List Task Inspector
44307 — Kanban Task Inspector
```

Reference width: 340px.

Use one reusable inspector.

Approved sections:

- Task details.
- Task ID.
- Task title.
- Status.
- Objective.
- Implementation scope.
- Prerequisites.
- Dependent tasks.
- Related requirements.
- Verification requirements.
- Last status update where applicable.
- Edit task.

Do not create separate inconsistent inspectors for each view.

Do not add an individual task prompt field, code editor, AI-generated implementation code, terminal, or Execute task button.

## 32. Source T-006 inspector example

Source task:

"T-006 — Implement transaction recording"

Objective:

"Implement validated income and expense recording."

Implementation scope:

- Transaction form.
- Input validation.
- Transaction persistence.

Prerequisites:

- T-003 — Configure authentication.
- T-004 — Create financial data models.
- T-005 — Build application shell.

Dependent tasks:

- T-007 — Implement transaction history.

Related requirements:

```text
PRD §4.2
AC-005
AC-006
```

Verification requirements:

"Validate the associated scenarios."

The selected Kanban source additionally displays:

"Last status update — Manual"

Use actual current task data.

Do not hardcode this inspector content for every selected task.

## 33. Related requirement navigation

Resolve actual stable references established during F13–F15.

A task may reference:

- Multiple features.
- Multiple PRD requirements.
- Multiple acceptance criteria.
- Relevant technology context.

The displayed PRD section number and criterion display ID are presentation labels.

The persistent relationship must use stable identifiers.

Implement relevant navigation to the actual source artifact.

For example:

- PRD §4.2 opens the actual current PRD section.
- AC-005 opens the actual criterion.
- Feature references resolve the corresponding Feature Canvas node where appropriate.

Preserve the same project identity.

Do not navigate to a different project's artifact.

If a referenced requirement no longer exists, preserve historical reference information and expose the actual review state.

Do not fabricate a valid source link.

## 34. Status selector

The inspector Status control must update the canonical implementation status.

Available values:

```text
To do
In progress
In review
Done
```

No fifth status is introduced for Needs review.

Changing status through the inspector must update:

- Canvas node treatment.
- List row treatment.
- Kanban column placement.
- Actual implementation progress.
- Last status update metadata.

Use the same central status-transition command for every view.

Do not update only the local inspector field.

Dependency warnings must be evaluated before the applicable Done transition.

Do not report a task successfully changed if persistence failed.

## 35. Edit task

The source includes Edit task but does not contain a dedicated complete editing form.

Reuse the inspector or existing compact dialog/form pattern with minimal source-consistent additions.

Editable planning fields should include:

- Task title.
- Objective.
- Implementation scope.
- Verification requirements.
- Applicable implementation group.
- Relevant source associations where supported.

Prerequisites use the dedicated dependency-selection workflow.

Status remains distinct from planning edits.

### Editing transaction

Opening Edit task initializes a temporary buffer.

Save validates and commits the intended change.

Cancel preserves the previous committed task.

Require a meaningful title.

Use reasonable structural validation for generated or manually authored planning fields.

Do not impose arbitrary word-count requirements.

Do not automatically replace unknown requirements with fabricated content.

Prevent loss of meaningful unsaved edits when switching the selected task.

Use the existing minimal unsaved-change convention.

Do not add confirmation dialogs when no meaningful edits exist.

---

# Part G — Task Management

## 36. Add task

Use the source-defined Add task action.

The reference does not establish a complete dedicated creation dialog.

Implement the smallest coherent form consistent with the shared Task Details editor.

Support:

- Meaningful task title.
- Applicable implementation group.
- Objective.
- Implementation scope.
- Verification requirements.
- Valid optional source references.
- Valid optional prerequisites.

New manually created tasks begin in To do unless an existing approved explicit status-selection workflow establishes otherwise.

Do not invoke AI automatically when Add task is clicked.

Do not create an incomplete committed task before form confirmation.

On success:

- Allocate unique task identifiers.
- Validate the complete proposed graph.
- Insert the task.
- Update Canvas, List, and Kanban.
- Update relevant counts and progress.
- Persist through the project service.

Cancel leaves the canonical artifact unchanged.

## 37. Task context menu

Use:

```text
43043 — Reusable Task Context Menu
44648 — Product Context Menu
```

Approved action inventory:

```text
View task details
Change status
Show in canvas
─────────────────
Edit task
Edit with AI
Add dependency
Duplicate task
Split task
─────────────────
Delete task
```

Preserve the actual source ordering and grouping.

Replace prohibited ellipsis triggers with the existing explicit Actions treatment.

### Action behavior

View task details opens the shared inspector.

Change status exposes the actual status-selection workflow.

Show in canvas switches to Canvas, resolves the actual task, and focuses it.

Edit task opens the manual editing workflow.

Edit with AI attaches the task to the Assistant without immediately modifying it.

Add dependency opens the prerequisite dialog.

Duplicate task creates a distinct planning task.

Split task opens the validated task-replacement workflow.

Delete task opens confirmation.

Do not add per-task prompt actions.

Do not add coding-agent execution controls.

## 38. Duplicate task

The source specifies Duplicate task without defining exact dependency-copy behavior.

Use a conservative deterministic policy.

Duplicate:

- Title, with distinguishable copy wording.
- Objective.
- Implementation scope.
- Verification requirements.
- Implementation group.
- Valid source references.
- Valid incoming prerequisite relationships where applicable.

Allocate a new unique internal ID and display ID.

Initialize the copied task in To do.

Do not inherit Done merely because the original task was completed.

Do not automatically redirect existing dependent tasks to the duplicate.

Do not automatically create additional outgoing dependency relationships.

Preserve the original task unchanged.

Validate the resulting graph.

Document the duplicate policy because the source does not fully specify dependency inheritance.

## 39. Split task

The source explicitly includes Split task.

Its complete manual editing dialog is not supplied.

The Graph Diff example demonstrates a planning task being replaced by two more focused tasks.

Implement a minimal structured split workflow consistent with that behavior.

Example:

```text
Original:
T-006 — Implement transaction recording

Replacement:
T-013 — Transaction service & validation
T-014 — Transaction recording UI
```

Allow the user to define meaningful replacement task records.

Do not require AI to perform a manual split.

### Dependency-preservation policy

A split operation must account for:

- Original incoming prerequisites.
- Original outgoing dependent relationships.
- Relationships among replacement tasks.
- Actual source requirement references.

Do not simply delete the original task and leave its dependent tasks pointing to a missing ID.

Provide a clear review of replacement and dependency changes before committing.

A reasonable default for a sequential split is:

- Original prerequisites attach to the first replacement.
- The second replacement depends on the first.
- Original dependent tasks depend on the final replacement.

This is a prototype default, not a universal rule.

Allow an appropriate explicit alternative dependency arrangement if the source task requires it.

Validate the final graph.

Do not assume every split must be sequential.

### Completed tasks

Splitting an existing completed or in-progress task can invalidate the interpretation of its status.

Do not silently mark all replacements Done.

Preserve the historical original record through recoverable revision metadata.

Use the smallest explicit review treatment for changes that affect existing implementation progress.

New replacement tasks default to To do unless the user explicitly establishes a valid different status.

Do not recycle the replaced task's identity.

## 40. Delete task

The source includes Delete task but no complete deletion-confirmation artboard.

Use the existing compact destructive-confirmation pattern.

Before deletion, calculate:

- Actual task being removed.
- Its prerequisite relationships.
- Its direct dependent tasks.
- Relevant source and progress implications.

If other tasks depend on it, explain the affected relationships.

Do not silently delete all dependent tasks.

Do not automatically connect all of the removed task's prerequisites to all of its dependents.

On confirmation:

- Remove only the intended task.
- Remove its incident dependency relationships.
- Preserve unrelated tasks.
- Mark affected dependents for review where their prerequisite meaning became unresolved.
- Update implementation order.
- Update progress counts.
- Update applicable revision history.
- Persist the coherent result.

Provide recoverable Undo through the established task mutation/history mechanism.

Undo must restore the original task identity and applicable relationships.

If the artifact changed materially after deletion, revalidate recovery rather than blindly restoring an invalid graph.

Do not resurrect a deleted project through an obsolete Undo action.

---

# Part H — Prerequisite Editing & Dependency Warnings

## 41. Add Prerequisite dialog

Use:

```text
43070 — Add Prerequisite Dialog
```

Reference size: 340 × 226px.

Source example:

```text
Add prerequisite — T-006

[Selected] T-003 — Configure authentication
[Selected] T-004 — Create financial data models
[Selected] T-005 — Build application shell
[       ] T-008 — Implement transaction categories

Cancel
Apply
```

Use the actual target task and available project task inventory.

Do not hardcode these choices.

Initialize the pending selection from the actual committed prerequisite set.

Support adding and removing prerequisites.

Do not modify the canonical graph while options are merely selected inside the dialog.

### Eligibility

The current task cannot depend on itself.

Another task may be unavailable as a prerequisite if the proposed relationship would create a cycle.

Distinguish invalid choices from ordinary unselected choices.

Provide concise meaningful explanation.

Do not hide all unavailable choices without making the reason understandable where relevant.

For multiple pending selections, validate the complete proposed set before Apply.

## 42. Apply prerequisite changes

On Apply:

1. Resolve the current target task.
2. Verify the relevant graph revision.
3. Validate all selected prerequisite IDs.
4. Construct the complete proposed next graph.
5. Check duplicate and cyclic relationships.
6. Commit only if valid.
7. Update affected task nodes.
8. Update prerequisite and dependent lists.
9. Recompute recommended implementation order.
10. Update review or warning metadata.
11. Persist the coherent result.

Cancel discards pending selections.

Do not partially add valid relationships while silently ignoring an invalid selected relationship and reporting overall success.

If an old dialog was opened before another graph mutation, revalidate against the latest graph.

## 43. Dependency warning

Use:

```text
44680 — Dependency Warning
44682 — Warning title
44683 — Warning content
44684 — Review prerequisites action
```

Source example:

"T-006 has incomplete prerequisites (T-003, T-004, T-005). Review before marking Done."

Action:

"Review prerequisites"

This warning concerns implementation progress.

It is not a dependency cycle.

A task may have a structurally valid dependency graph while its prerequisite tasks are not yet Done.

Keep these conditions distinct:

- Invalid dependency relationship.
- Valid dependency whose prerequisite is unfinished.
- Task requiring review after requirement changes.
- Task implementation status.

### Done transition policy

The source describes a warning and review action rather than an unconditional hard block.

Use the following conservative prototype policy:

- Evaluate unfinished direct prerequisites before marking a task Done.
- Show the source-supported warning.
- Preserve the current status until the user intentionally resolves or acknowledges the warning.
- Allow a deliberate override if the user confirms that implementation was completed outside the planned dependency order.
- Keep the warning or relevant review metadata discoverable.
- Never automatically mark prerequisite tasks Done.

The precise override interaction is not fully defined by the source.

Implement the smallest clear confirmation treatment and document it.

Do not impose a rigid status-transition workflow that prevents all legitimate manual progress corrections.

### Review prerequisites

Open or reveal the actual prerequisite task inventory.

Allow inspecting their current statuses.

Do not generate unrelated tasks or modify prerequisites merely because the warning was opened.

---

# Part I — Kanban & Implementation Progress

## 44. Kanban source references

Use:

```text
43975 — Initial (All To Do)
44069 — Active Implementation
44188 — Selected Task
44341 — All Tasks Done

43064 — Reusable Kanban Card
```

The source establishes exactly four status columns:

1. To do.
2. In progress.
3. In review.
4. Done.

Keep empty columns visible.

Do not introduce:

- Backlog.
- Blocked.
- Needs review as a status column.
- Archived.
- Testing.
- Cancelled.

Those additional statuses are not part of the approved task model.

A dependency warning or Needs review indicator may accompany any applicable implementation status.

## 45. Kanban card

Reusable reference size: approximately 260 × 82px.

Approved card anatomy:

```text
T-006                         Actions

Implement transaction recording

Transactions — 3 prerequisites
```

Preserve compact spacing and source-defined typography.

Use actual group or feature context and prerequisite summary.

The card's containing column establishes its implementation status.

Do not add large redundant colored status badges to every Kanban card.

Clicking a task opens the shared Task Details inspector.

Card menu actions operate on the same canonical task identity.

Do not introduce user avatars, story points, sprint labels, estimated hours, or deadlines.

## 46. Manual drag-and-drop

Implement actual manual Kanban status changes through drag-and-drop.

This is a functional runtime requirement for the approved Kanban experience, even though static artboards do not show the drag gesture itself.

Requirements:

- Drag an actual task card.
- Highlight the applicable destination column.
- Commit the intended status transition.
- Preserve task identity.
- Preserve source references.
- Preserve prerequisites.
- Update all three views.
- Update progress.
- Record manual status provenance.
- Handle invalid or cancelled drops.

Do not create a duplicate card when moving it between columns.

Do not temporarily remove the only canonical task record.

Use an accessible Change status action as an alternative to dragging.

### In-column ordering

The source does not define a complete manual Kanban ranking system.

If reordering inside a column is implemented, store it separately from dependency-based recommended implementation order.

Do not let visual Kanban ordering mutate prerequisite relationships.

Do not let Kanban ordering override topological task ordering in List.

### Drag cancellation and failed persistence

A cancelled drag restores the previous valid presentation.

If a status change fails to persist:

- Preserve the last valid committed status.
- Provide recoverable feedback.
- Do not leave Canvas and List disagreeing with Kanban.
- Allow retry of the actual failed operation.

Do not report success merely because the card moved visually.

## 47. Initial Kanban state

Use frame 43975.

Source example:

```text
Implementation progress — 0 of 12 tasks done
0%

To do          12
In progress     0
In review       0
Done            0
```

Newly generated tasks belong to To do.

Do not create simulated implementation progress automatically.

The source shows only representative cards under To do.

Render the actual complete task collection.

Do not omit tasks just because they are outside the visible artboard.

## 48. Active implementation state

Use frame 44069.

Source example:

```text
Implementation progress — 4 of 12 tasks done
33%

To do           5
In progress     2
In review       1
Done            4
```

Render actual status-derived counts.

Do not copy these numbers into every project.

The four column totals must equal the total canonical task count when no filters are active.

If filters are active, preserve a clear distinction between filtered column counts and global project implementation progress.

Do not calculate overall progress solely from displayed matching tasks.

## 49. All tasks done

Use frame 44341.

Source example:

```text
Implementation progress — 12 of 12 tasks done
100%
```

Derive this state from actual task statuses.

Do not show All tasks done because the user copied an implementation prompt or connected a CLI.

Do not add confetti, generic celebration banners, badges, or automatic project deployment.

A 100% implementation-progress state only means all current tasks are marked Done.

It is not proof that:

- The planned application works.
- All acceptance tests passed.
- Production deployment succeeded.
- Every requirement is fully implemented.
- Every upstream requirement remains current.

Tasks requiring review remain separately identifiable even when every task is marked Done.

## 50. Progress calculation

Use one shared deterministic selector:

```ts
const totalTasks = tasks.length
const doneTasks = tasks.filter(
  task => task.status === 'done'
).length

const progress =
  totalTasks > 0
    ? (doneTasks / totalTasks) * 100
    : 0
```

Adapt to actual domain types.

Use the source-supported whole-percentage presentation.

The denominator includes every applicable committed task.

Do not include:

- Unaccepted proposed tasks.
- Abandoned creation forms.
- Decorative group nodes.
- Removed tasks.
- Invalid duplicate records.

Do not exclude a task simply because it is filtered out or outside the current Canvas viewport.

Do not count In review as Done.

Do not calculate a weighted completion score unless explicitly approved in a later requirement.

For zero tasks, show the appropriate empty planning state instead of misleadingly showing 100%.

## 51. Last status update

The selected Kanban source establishes:

"Last status update — Manual"

Preserve actual status provenance.

Supported source values:

- Manual.
- CLI.

Use actual timestamps where available and appropriate.

Do not fabricate a CLI update source for a manual change.

Do not change status provenance when the user merely edits a task's title or description.

Status-update metadata belongs to the task's progress history rather than its semantic requirement content.

---

# Part J — Search, Filters & Cross-View Synchronization

## 52. Search

Use the source compact Search action.

Implement actual local search over relevant task data.

Support matching:

- Display ID.
- Task title.
- Objective.
- Applicable implementation group.
- Feature context.
- Relevant source identifiers.

Normalize surrounding whitespace and match case-insensitively.

Do not call AI or an external search API.

The exact expanded Search treatment is not fully shown in the source.

Reuse the established compact canvas/workspace search pattern.

Document the minimal runtime adaptation.

### Canvas search

Search results must resolve actual task IDs.

Selecting a result:

- Makes the task reachable.
- Focuses the viewport.
- Updates selection.
- Opens the appropriate inspector where consistent with the existing interaction.

Do not generate a duplicate visual node to represent a search result.

### List and Kanban search

Filter actual displayed tasks.

Preserve underlying canonical records.

Do not rewrite implementation order or status merely because a search query changed.

## 53. Filter

The source includes a compact Filter action but does not provide a complete filter-option reference.

Use a minimal coherent set grounded in the actual domain:

- Implementation status.
- Implementation group.
- Needs review.
- Unfinished prerequisite state where useful.

Use existing Base UI filter primitives.

Do not introduce arbitrary additional priority, assignee, sprint, or deadline filters.

Support clearing filters.

Search and filters must compose predictably.

A filtered task remains part of the actual artifact.

### Canvas filtering

Do not create broken dependency relationships in the canonical graph.

If a filtered projection hides prerequisite nodes, preserve accurate dependency information through node summaries, inspector, or a source-consistent visual treatment.

Do not draw floating edges to absent visible endpoints.

Do not calculate global implementation order from an incomplete filtered graph.

## 54. One canonical task collection

All three views must consume the same current task state.

Required behavior:

```text
Kanban status change
        ↓
Canonical task mutation
        ↓
Updated task artifact
        ↓
Canvas + List + Kanban + Inspector
```

Do not maintain:

```text
canvasTasks[]
listTasks[]
kanbanTasks[]
```

as independently writable canonical datasets.

A task edited in Canvas must immediately reflect that change in List and Kanban.

A prerequisite changed in the inspector must update the Canvas edges and List implementation order.

A status update received through the simulated CLI adapter must update every view.

Switching view must not reset valid task edits.

Preserve appropriate selection, query, filter, and presentation state.

---

# Part K — Requirement Changes & Task Review

## 55. Task Needs Review state

Use:

```text
43016 — Needs Review node component
44686 — Task Needs Review notice
44688 — Notice title
44689 — Notice content
44690 — Review task action
```

Source example:

"PRD §4.2 changed after T-009 was marked Done. Review affected requirements."

Action:

"Review task"

This demonstrates a completed task whose requirements may have changed.

Do not automatically convert it to To do.

Do not treat the example T-009 reference as a universally valid relationship.

Derive actual affected task and source requirement information.

## 56. Source revision tracking

Reuse the revision and stable-reference contracts established during F13–F15.

A task may become affected by:

- Material PRD requirement changes.
- Changed acceptance criteria.
- Removed source criteria.
- Changed feature requirements.
- Removed feature relationships.
- Relevant selected-technology changes.

Do not mark every task stale because an unrelated visual change occurred.

The following should not independently invalidate requirements:

- Theme switching.
- Canvas viewport pan.
- Canvas node position changes.
- Opening the inspector.
- Switching Canvas/List/Kanban.
- Search and filter changes.
- Formatting-only PRD changes where the existing material-change policy distinguishes them.

Use actual available source mappings.

Do not claim precise semantic impact analysis where the prototype only knows source IDs and revisions.

If impact cannot be established precisely, retain a conservative review-required state.

## 57. Review task

The Review task action must reveal actual affected information.

Support:

- Inspecting current task content.
- Inspecting affected source requirements.
- Navigating to relevant PRD or AC content.
- Correcting missing source links.
- Manually updating the task.
- Requesting a mock AI proposal.
- Explicitly acknowledging completed review.

Do not automatically rewrite the task.

Do not clear review state merely because the inspector opened.

### Review acknowledgment

Distinguish:

- Original task generation revision.
- Latest reviewed source revision.
- Current source revision.
- Current implementation status.

A deliberate review acknowledgment may clear the requirement-review indicator without changing implementation status when appropriate.

Do not claim the code was retested or updated merely because the planning task was reviewed.

The exact acknowledgment interaction is not fully specified by FigCraft.

Document the prototype policy.

## 58. Requirements changed versus progress changed

Keep these operations separate.

A manual or simulated CLI status update must not invalidate the semantic task plan.

A source requirement change may invalidate the planning task but must not automatically erase its historical implementation progress.

If a task is Done and Needs review:

- Done remains its current implementation status.
- Needs review remains visible.
- Progress remains derived from implementation statuses.
- The user can intentionally revise or reopen the task.

Do not silently reset all Done tasks when the PRD changes.

---

# Part L — Task AI Assistant

## 59. Assistant composition

Use:

```text
43513 — Canvas / AI Assistant Open
43549 — Assistant Panel
```

Reference width: 296px.

Reuse F14–F15 shared assistant infrastructure.

Approved source example:

User instruction:

"Split transaction recording into service and UI tasks."

Proposal summary:

"2 tasks added — 1 replaced — 4 dependency changes"

Action:

"Review changes →"

Correct the inherited PRD placeholder to:

"Ask anything about these tasks..."

Do not introduce a general-purpose AI chatbot, AI model selector, coding agent, terminal, or per-task implementation prompt.

## 60. Edit with AI

Attach the selected task as contextual input.

Include:

- Stable project identity.
- Task artifact identity.
- Relevant task ID.
- Current planning revision.
- Objective.
- Implementation scope.
- Verification requirements.
- Prerequisites.
- Dependent tasks.
- Relevant PRD and AC references.

Detaching context must not delete the task.

Opening Edit with AI must not mutate canonical task data.

Use the existing contextual assistant pattern.

Do not automatically send an unrelated generation instruction merely because the context menu was selected.

## 61. Mock Task Assistant provider

Use a typed deterministic mock provider.

Illustrative request:

```ts
type TaskAssistantRequest = {
  projectId: string
  artifactId: string
  basePlanRevision: string
  sourcePrdRevision: string
  sourceAcRevision: string
  sourceFeatureRevision: string
  sourceStackRevision: string
  instruction: string
  selectedTaskIds?: string[]
}
```

Adapt to the current architecture.

Supported outcomes:

- Informational response.
- Proposed task additions.
- Proposed task modifications.
- Proposed task removals.
- Proposed dependency changes.
- Proposed split/replacement.
- Controlled failure.
- Cancellation.
- Conditional insufficient AI usage.

Do not integrate an actual LLM.

Do not execute commands or implement software.

The assistant plans tasks; it does not perform them.

Use the source split example for a relevant Fintrack fixture.

For other requests, use bounded context-aware prototype behavior.

If the request cannot be meaningfully simulated, return an honest limited response rather than fabricating successful arbitrary changes.

## 62. Assistant lifecycle

Reuse existing project- and artifact-scoped:

- Conversation identity.
- Message persistence.
- Instruction drafts.
- Selected context.
- Generating state.
- Stop action.
- Retry.
- Proposal state.
- Stale-result protection.

Stop must abort or invalidate the active mock request.

Do not allow a cancelled response to create a proposal or modify the task graph.

Do not let an old project's response appear under a newly opened project.

Do not let an AC or PRD assistant response mutate Task Workspace data.

---

# Part M — Graph Diff & Task Proposal Review

## 63. Proposal boundary

AI-generated task changes must not mutate the canonical task collection directly.

Required flow:

```text
User instruction
       ↓
Mock Task Assistant
       ↓
Validated task and dependency proposal
       ↓
Graph changes / Task details review
       ↓
Apply changes or Discard
```

The actual implementation plan remains unchanged before Apply.

Do not create proposed tasks inside the live Kanban.

Do not count proposed tasks in progress.

Do not remove the original task while the proposal is still pending.

## 64. Proposal domain

Represent actual semantic changes.

A task proposal may include:

- Added tasks.
- Removed tasks.
- Modified tasks.
- Replaced tasks.
- Added dependencies.
- Removed dependencies.
- Changed source references.
- Changed implementation groups.

Use stable task identities.

An illustrative representation:

```ts
type TaskPlanProposal = {
  id: string
  projectId: string
  artifactId: string
  basePlanRevision: string
  sourceRevisionFingerprint: string
  changes: TaskPlanChange[]
  status:
    | 'ready'
    | 'outdated'
    | 'applying'
    | 'applied'
    | 'discarded'
    | 'apply-failed'
}
```

Use actual current domain conventions.

Do not store model-generated executable code or arbitrary commands.

Validate the complete proposed next graph before allowing application.

Do not define a proposal as an unvalidated set of React Flow nodes and edges.

## 65. Graph Diff source

Use:

```text
44700 — Graph Diff Preview / Revised
63457 — Dark counterpart

44737 — Review Header
44740 — Review Content
44741 — Before Panel
44749 — After Panel
44759 — Action Footer
```

Approved review controls:

```text
Review proposed changes

Graph changes | Task details

Close

Before
After

Discard
Apply changes
```

The source establishes two review modes.

Graph changes shows the structural effect.

Task details shows the actual task content affected by the proposal.

Do not add unrelated comparison scores or an AI confidence meter.

Do not replace this review with raw JSON or a Git-style patch.

## 66. Source split example

The source illustrates:

Before:

```text
T-003 — Configure authentication

T-006 — Implement transaction recording

T-007 — Implement transaction history
```

After:

```text
T-003 — Configure authentication

T-013 — Transaction service & validation

T-014 — Transaction recording UI

T-007 — Implement transaction history
```

The original T-006 receives removal treatment.

The replacement tasks receive addition treatment.

This visual is an illustrative subset of the full graph.

Do not infer that T-004 and T-005 prerequisites should be deleted merely because they are not displayed in the simplified Graph Diff reference.

Do not hardcode four dependency changes unless the actual proposal contains exactly four.

Compute summary counts from actual validated changes.

## 67. Graph changes review

Display actual relevant before and after task relationships.

Requirements:

- Retained tasks remain identifiable.
- Removed tasks are explicit.
- Added tasks are explicit.
- Changed prerequisite relationships are visible.
- Important unchanged surrounding context remains understandable.
- The preview corresponds to the actual proposed final graph.

A scoped affected-subgraph presentation is acceptable and matches the source's simplified composition.

Do not hide relevant incident dependency changes outside the visible subgraph.

Provide appropriate access to the complete affected relationships.

Use a lightweight read-only visualization or scoped React Flow preview where justified.

Do not mount two unnecessary full-size interactive graph editors merely to render a small affected-subgraph comparison.

Do not permit editing inside the proposal graph preview.

## 68. Task details review

The source exposes a Task details review tab but does not contain a complete dedicated example of its body.

Use a minimal task-specific structured comparison consistent with F14–F15 review conventions.

Show meaningful differences in:

- Title.
- Objective.
- Implementation scope.
- Verification requirements.
- Group.
- Source references.
- Prerequisites.
- Dependent relationships where affected.

Removed tasks must show their relevant prior content.

Added tasks must show their actual proposed content.

Do not hide modifications merely because the graph shape remains unchanged.

Do not display one task title as a complete review when its objective and verification requirements were also rewritten.

Use existing semantic diff tokens.

The Graph changes and Task details tabs refer to the same proposal.

Switching review modes must not generate a new proposal.

## 69. Proposal application

Before Apply:

1. Resolve the actual project and task artifact.
2. Validate proposal identity.
3. Verify the current semantic plan revision.
4. Verify relevant source revisions.
5. Resolve conflicting unsaved task edits.
6. Validate every proposed task.
7. Validate all prerequisite references.
8. Validate acyclicity.
9. Preserve recoverable pre-apply history.
10. Prevent duplicate application.

Apply the complete proposal as one coherent transaction.

On success:

- Update canonical task records.
- Update canonical dependencies.
- Preserve retained task identities.
- Update affected source references.
- Update implementation order.
- Update applicable graph positions.
- Update Kanban and progress.
- Update relevant review metadata.
- Mark the proposal Applied.
- Persist the resulting artifact.

Do not partially apply a split while leaving invalid outgoing references.

Do not automatically mark new tasks Done.

### Preserve unrelated status updates

A manual or simulated CLI status update may arrive while a semantic proposal is pending.

The proposal must not overwrite newer implementation statuses for logically retained tasks.

Keep semantic plan revision and progress-update identity sufficiently distinct.

Reconcile retained task statuses from the current valid records when applying a compatible semantic proposal.

If the proposal removes or replaces a task whose implementation status changed after proposal creation, require appropriate renewed review rather than silently losing that newer progress information.

Do not treat every harmless status update as a reason to discard an otherwise valid unrelated planning proposal.

Document the conflict policy.

## 70. Discard, outdated, and failed proposals

Discard leaves the live task artifact unchanged.

Closing review does not imply Apply or Discard.

Use existing F14–F15 stale-proposal protection.

An AI proposal may become outdated when:

- Tasks were added, removed, or edited.
- Prerequisites changed.
- Relevant source requirements changed.
- The current artifact was restored.
- Conflicting newer changes make the proposed replacement unsafe.

Do not apply outdated proposals.

Provide the existing review-current-state or regenerate recovery path.

On apply failure:

- Preserve the actual current task graph.
- Preserve recoverable editing buffers.
- Preserve the proposal.
- Preserve current implementation statuses.
- Allow retry only after revalidation.

Do not create false successful revision metadata.

Do not mark the proposal Applied before persistence succeeds.

---

# Part N — CLI Progress Simulation

## 71. Scope boundary — critical

The source explicitly includes CLI progress synchronization.

However, F16 remains frontend-only.

Implement:

- Typed local progress-event contract.
- Deterministic simulated event handling.
- Status update provenance.
- Source-supported incoming update feedback.
- Synchronization failure presentation.
- Reconnect navigation or recovery contract.
- Safe conflict handling.

Do not implement:

- Actual Specenter CLI.
- CLI package publication.
- API authentication.
- Project access tokens.
- WebSockets.
- Real SSE subscriptions.
- Terminal command execution.
- Local file access.
- Local repository scanning.
- Coding-agent integrations.
- Actual cloud synchronization.

F17 owns the frontend CLI setup and project-level handoff experience.

Production CLI communication and authorization belong to later backend implementation.

Do not claim the CLI exists or that an actual local coding agent is running.

## 72. Incoming Status Update

Use:

```text
44670 — Incoming Status Update (CLI)
44672 — Update heading
44673 — Update content
```

Source example:

"T-003 — Configure authentication moved to In progress via Specenter CLI."

The simulated event must target an existing actual task.

The displayed task name and status must derive from the accepted event.

Do not show this notification on every Kanban visit.

Do not fabricate a CLI status update when the user manually drags a card.

Use a controlled test fixture or mock service operation to demonstrate this state.

Do not expose unrelated public debug buttons.

## 73. Progress event contract

A suitable frontend contract:

```ts
type TaskProgressEvent = {
  eventId: string
  projectId: string
  taskId: string
  status: ImplementationStatus
  source: 'cli'
  occurredAt: string
  sequence?: number
}
```

Adapt to existing project and mock-event conventions.

This is a future integration boundary, not an implemented network protocol.

Validate:

- Event identity.
- Current project identity.
- Existing task identity.
- Supported implementation status.
- Valid event ordering information.
- Duplicate-event handling.
- Relevant conflict policy.

Do not create a new task when an incoming event references an unknown task.

Do not update another project from the current task workspace.

Do not allow delayed duplicate events to overwrite a newer accepted status.

Prefer deterministic event sequencing or existing revision conventions where available.

Do not assume client wall-clock timestamps alone provide a reliable distributed ordering guarantee.

## 74. Apply simulated CLI status update

Route accepted events through the same canonical status-mutation boundary used for manual changes.

Update:

- Task status.
- Relevant Kanban column.
- Canvas node status.
- List row status.
- Implementation progress.
- Last status update source.
- Appropriate event feedback.

Do not modify task title, objective, requirements, or prerequisites from a status-only event.

Do not change semantic plan content unnecessarily.

### Dependency warnings on incoming updates

An incoming simulated Done event represents reported implementation progress.

It is not proof that its prerequisites are complete.

Apply the documented conflict policy.

Preserve the event as reported progress when appropriate while surfacing unfinished prerequisite or review information.

Do not automatically mark all prerequisite tasks Done.

Do not generate fake prerequisite-completion events.

## 75. Synchronization Failure

Use:

```text
44674 — Synchronization Failure
44676 — Failure title
44677 — Failure content
44678 — Reconnect CLI
```

Approved source content:

"CLI authorization expired. Current Kanban progress is preserved."

Action:

"Reconnect CLI"

This is a simulated future-integration failure state.

Do not claim that a real authorization token expired when no real CLI connection exists.

Maintain appropriate prototype connection state in the existing mock architecture.

On simulated failure:

- Preserve all previously accepted progress.
- Keep manual Kanban editing available.
- Keep all planning artifacts intact.
- Do not reset implementation statuses.
- Do not clear task history.
- Provide the F17 reconnect/setup destination or smallest temporary handoff.

Do not automatically mark the simulated connection restored without an explicit successful mock recovery result.

Do not implement token issuance or actual terminal reconnection during F16.

---

# Part O — Implementation Dropdown & F17 Boundary

## 76. Implementation dropdown

Use:

```text
44436 — Implementation Dropdown / Open
44632 — Product Dropdown Instance
43031 — Reusable Dropdown Component
```

Reference dimensions: 280 × 117px.

Approved action inventory:

```text
Implement with AI
Set up CLI and copy the project prompt.

Export project
Download planning files.
```

Preserve the actual source icon treatment, action titles, descriptions, separator, and compact menu composition.

Do not add:

- Generate code.
- Execute all tasks.
- Run current task.
- Deploy application.
- Copy individual task prompt.
- Select coding model.

The project-level actions must remain accessible regardless of the current Canvas/List/Kanban view.

## 77. Implement with AI availability

Use:

```text
44692 — Implementation Unavailable & Export Available
44694 — Implement with AI (Unavailable)
44695 — Complete task plan before copying project prompt.
```

The source establishes an unavailable state for an incomplete task plan.

Define availability based on actual valid planning data.

A meaningful implementation handoff generally requires:

- Valid project identity.
- Confirmed project context.
- Available PRD.
- Available AC artifact.
- Valid meaningful task collection.
- Valid prerequisite graph.
- Applicable review requirements resolved or explicitly acknowledged.

Do not require every task to be Done before implementing the project.

A newly generated valid task plan with all tasks in To do should be eligible for the implementation handoff.

Do not confuse implementation-plan completeness with implementation progress.

The source does not define a complete readiness algorithm.

Use a conservative documented readiness policy compatible with existing F11–F15 progression rules.

Do not invent subscription or plan restrictions.

## 78. Export Project availability

The source keeps Export project available even when Implement with AI is unavailable.

Preserve this distinction.

Export project must remain able to access available planning artifacts according to the F17 export policy.

Do not disable all export functionality merely because the task plan is incomplete.

Do not require a connected CLI for exporting local planning documents.

Do not consume mock AI usage for manual export.

## 79. F17 handoff

Inspect the actual next page:

```text
08 · Implement & Export
Page ID: 44903

44904 — Implement with AI / Initial Setup
44954 — Implement with AI / Returning User
45002 — Implement with AI / Project Access Confirmed
45049 — Expanded Project Prompt
45085 — CLI Setup States & Handoff Feedback

45120 — Export Project / All Artifacts Selected
45168 — Export Project / Selected Artifacts
45216 — Export Project / Single Markdown
45264 — Export Project / File Content Preview
45294 — Export Project / Export Ready
45312 — Export Validation & Recovery States
```

Prepare a coherent F17 navigation and read-model contract.

F17 must be able to consume:

- Stable project identity.
- Current confirmed discovery.
- Current selected stack.
- Feature hierarchy.
- Current PRD.
- Current AC.
- Current task plan.
- Actual prerequisite relationships.
- Dependency-based implementation order.
- Actual implementation statuses.
- Requirement-review information.
- Applicable planning readiness.
- Simulated CLI connection metadata where appropriate.

Do not implement the full F17 UI during F16.

Do not generate the final project implementation prompt during F16.

Do not create ZIP export, executable CLI commands, authentication tokens, or actual installation workflows during F16.

If destination routes are not yet implemented, use the smallest compatible temporary navigation boundary and clearly record it in the handoff.

Do not display a fake completed CLI setup or export result.

---

# Part P — Persistence, History & Recovery

## 80. Canonical persistence

Extend the existing canonical project service.

Persist relevant:

- Task records.
- Stable internal and display IDs.
- Implementation group associations.
- Objective, scope, and verification requirements.
- Source references.
- Prerequisite relationships.
- Implementation statuses.
- Last status update metadata.
- Requirement-review state.
- Semantic plan revision.
- Progress-update metadata.
- Canvas positions.
- Applicable viewport preferences.
- Relevant Kanban ordering.
- Recoverable proposals and history according to existing policy.

Do not create a separate unrelated task database.

Use TanStack Query for appropriate project read models.

Use Zustand for genuinely interactive canvas and working state where justified.

Do not duplicate the entire canonical task artifact into several independently mutable stores.

## 81. Save lifecycle

Use the established persistence conventions.

Requirements:

- Commit semantic operations at appropriate boundaries.
- Commit status changes coherently.
- Avoid writes on every drag pixel.
- Prevent out-of-order saves from overwriting newer progress.
- Preserve meaningful unsaved form input.
- Preserve last valid persisted state.
- Reflect actual save failures.
- Support retry.

Do not report successful persistence before the relevant operation succeeds.

Do not let a background project query refetch reset the user's working graph.

Do not let stale save callbacks recreate a deleted project.

Do not treat local prototype persistence as production cloud synchronization.

## 82. Undo and task revisions

The source Canvas toolbar explicitly contains Undo.

Implement real Undo for applicable planning mutations and completed presentation changes.

Reuse appropriate F13 history infrastructure.

Meaningful undoable operations may include:

- Add task.
- Edit task.
- Duplicate task.
- Split task.
- Delete task.
- Dependency change.
- Completed node drag.
- Auto layout.

Do not create one Undo entry per pointer movement.

Do not record history for opening a menu, changing a filter, or ordinary viewport movement.

### Manual and CLI status handling

Do not allow a planning Undo operation to silently reverse newer unrelated manual or CLI implementation progress.

Separate semantic/layout history from status-event history where appropriate.

For example:

Undoing Auto layout restores positions; it must not restore yesterday's task statuses.

Undoing a dependency change restores the relevant relationship; it must not overwrite unrelated newer progress.

If an Undo operation restores or replaces tasks whose statuses changed after the original transaction, use a safe conflict policy rather than blindly applying an obsolete full-artifact snapshot.

Do not present the source Canvas Undo action as a universal time-machine that overwrites everything.

### Redo

The revised F16 Canvas source displays Undo but does not display a separate Redo toolbar action.

Preserve the source action inventory.

Reuse internal redo capabilities or established keyboard behavior where appropriate without adding an unnecessary new visible toolbar control.

Document the implemented history behavior.

## 83. Revision history

Reuse existing shared artifact history conventions where applicable.

Use immutable planning snapshots or equivalent recoverable revision records.

Do not invent a complete new version-history application.

Keep historical semantic task content distinct from current implementation progress.

A historical task-plan preview must be read-only.

If restoration is exposed through the existing shared history mechanism:

- Preserve the current recoverable planning snapshot.
- Restore as a new planning revision.
- Preserve retained task identities.
- Revalidate dependencies and source references.
- Reconcile current implementation progress conservatively.
- Invalidate conflicting pending proposals.

Do not silently rewind actual reported status updates merely because an older plan was restored.

Historical restoration involving removed or reintroduced tasks requires clear documented progress handling.

## 84. Empty and invalid task artifacts

The F16 source does not contain dedicated complete empty, initial-loading, or invalid-graph artboards.

Reuse the smallest source-consistent recovery patterns established during F13–F15.

Distinguish:

- No tasks generated.
- Valid empty task collection.
- Loading failure.
- Partial generation result.
- Invalid prerequisite relationships.
- Existing valid artifact undergoing background retrieval.

When no task plan exists, expose appropriate access to:

- Existing F15 Generate tasks workflow.
- Manual Add task.

Do not automatically generate tasks on route entry.

Do not replace a valid previously edited artifact with a sample graph.

Preserve invalid recovered records for repair rather than silently discarding user-authored task content.

Do not attempt topological sorting or implementation handoff on a graph that has unresolved cyclic or missing dependency references.

## 85. Partial generation and failed operations

If F15 supplies a partial task-generation result:

- Preserve valid generated tasks.
- Identify missing portions where actual metadata is available.
- Allow manual completion.
- Retry only the appropriate missing generation portion.
- Preserve already edited task data.
- Review new additions before replacing existing meaningful planning content.

Do not create duplicate tasks while retrying.

Use existing deterministic generation providers rather than another independent task-generation system.

For save, layout, assistant, or proposal failures, retain the appropriate recoverable state.

Do not use one generic Retry action that cannot identify the original failed operation.

## 86. Conditional insufficient AI usage

Reuse the existing frontend limitation contract.

Respect the approved pricing model:

- Free, Pro, Max.
- Monthly usage consumed before extra usage.
- Eligible paid subscribers may purchase extra usage.
- No automatic top-up.
- Manual editing and export remain free.

When a mock Task Assistant or missing-task generation operation reports insufficient usage:

- Preserve the current task plan.
- Preserve implementation progress.
- Stop only the affected AI-style operation.
- Provide the appropriate existing recovery navigation.

Keep available:

- Manual Add task.
- Edit task.
- Duplicate task.
- Manual Split task.
- Dependency editing.
- Search and filtering.
- Canvas positioning.
- Auto layout.
- Manual status updates.
- Kanban.
- Applicable Undo.
- Export navigation.

Do not invent usage costs or fabricated billing deductions.

Do not add intrusive per-operation confirmation dialogs.

---

# Part Q — Responsive Design & Appearance

## 87. Desktop composition

Preserve the actual Default, Selected Task, and Assistant Open source layouts.

Desktop regions:

- Shared 50px global topbar.
- Shared 50px navigation rail.
- 44px Task Workspace toolbar.
- Main artifact content.
- Optional 296px secondary Assistant.
- Optional 340px Task Details inspector.

Do not squeeze every panel into a fixed-width workspace without handling available space.

If simultaneous Assistant and inspector presentation requires an adaptation not defined by the source, reuse the existing responsive panel policy.

Do not create a new unrelated sidebar system.

### View-specific scrolling

Canvas uses its own viewport.

List uses an appropriate scrollable content area.

Kanban uses bounded board and column scrolling.

Do not make the complete browser document scroll horizontally because the Kanban board contains several columns.

Do not force unnecessary nested vertical scrollbars.

## 88. Tablet

Use:

```text
44764 — Task Workspace / Tablet
63521 — Dark counterpart
```

Reference viewport: 768 × 1024px.

The source retains:

- 50px global topbar.
- Compact PRD / AC / Tasks navigation.
- Implementation dropdown.
- 50px navigation rail.
- 718px workspace region.
- Canvas/List/Kanban controls.
- Search.
- Filter.
- Add task.

The representative Tablet design shows compact Kanban content.

Preserve access to the actual complete task collection and all four statuses.

Do not reduce the board to only the two illustrated columns.

Use appropriate responsive scrolling or layout adaptation.

Ensure the shared inspector and Assistant remain accessible.

## 89. Mobile Kanban

Use:

```text
44832 — Kanban / Mobile
63589 — Dark counterpart
```

Reference viewport: 390 × 844px.

Source regions:

- Compact project header: 48px.
- Canvas/List/Kanban navigation: 40px.
- Main content region.
- Implementation progress summary.
- Status heading and count.
- Task cards.

Source example:

```text
Fintrack                     Implementation

Canvas     List     Kanban

4 of 12 tasks done — 33%

To do (5)

T-006
Implement transaction recording
Transactions — 3 prerequisites
```

The source shows only representative To do cards.

Do not remove other statuses or tasks on Mobile.

Preserve access to all four status groups.

Use a minimal mobile-friendly board navigation or grouped vertical arrangement consistent with source composition.

Document the chosen method because the static Mobile frame does not show all four status regions.

## 90. Mobile Canvas, List, and inspector

The source provides a dedicated Mobile Kanban frame but not complete separate Mobile Canvas and List artboards.

Do not invent an unrelated mobile application design.

Use existing responsive Main Workspace and F13 canvas conventions.

### Mobile Canvas

Preserve:

- Touch pan.
- Pinch zoom.
- Actual dependency graph.
- Accessible search.
- Appropriate task selection.
- Existing essential graph controls.

Do not shrink the complete Desktop canvas chrome into unreadable controls.

### Mobile List

Preserve:

- Actual recommended implementation order.
- Task identities.
- Prerequisite access.
- Status.
- Shared task details.

Use source-consistent compact row adaptation or bounded table scrolling.

### Mobile inspector

Use the existing responsive sheet or overlay treatment established in previous tasks.

Do not place a fixed 340px inspector beside a 390px viewport.

Preserve editing functionality and status changes.

Ensure controls remain reachable with the mobile keyboard open.

The Change status action must remain usable without drag-and-drop.

## 91. Light and Dark appearance

Reuse the existing F02 appearance mechanism.

Inspect all Dark counterparts.

Apply actual semantic tokens to:

- Global topbar.
- Navigation rail.
- Workspace toolbar.
- Canvas surface.
- Functional dotted grid.
- Task nodes.
- Edges.
- Selected state.
- Implementation phase labels.
- Minimap.
- List rows.
- Kanban columns.
- Kanban cards.
- Status indicators.
- Needs review.
- Task inspector.
- Dependency dialog.
- Graph Diff.
- CLI recovery feedback.
- Implementation dropdown.

Reuse source-supported canvas-specific tokens where applicable.

Do not automatically invert all colors.

Do not add a second theme store.

Theme changes must preserve:

- Canonical task collection.
- Current graph positions.
- Selected task.
- Active view.
- Current statuses.
- Pending edits.
- Search and filters.
- Pending proposal.
- Relevant history.
- Simulated CLI update state.

Do not remount the complete React Flow graph unnecessarily when appearance changes.

---

# Part R — Implementation Organization & Performance

## 92. Suggested source organization

Adapt to existing repository conventions.

A reasonable direction:

```text
src/
├── components/
│   └── layout/
│       └── main-workspace/
│           └── Existing shared shell
│
├── features/
│   └── tasks/
│       ├── components/
│       │   ├── task-workspace.tsx
│       │   ├── task-toolbar.tsx
│       │   ├── task-inspector.tsx
│       │   ├── task-editor.tsx
│       │   ├── task-actions.tsx
│       │   └── implementation-dropdown.tsx
│       ├── canvas/
│       │   ├── task-canvas.tsx
│       │   ├── task-node.tsx
│       │   ├── task-edge.tsx
│       │   └── dagre-layout.ts
│       ├── list/
│       │   └── task-list.tsx
│       ├── kanban/
│       │   ├── task-kanban.tsx
│       │   ├── kanban-column.tsx
│       │   └── kanban-card.tsx
│       ├── dependencies/
│       │   ├── prerequisite-dialog.tsx
│       │   └── dependency-warning.tsx
│       ├── domain/
│       │   ├── task-schema.ts
│       │   ├── task-commands.ts
│       │   ├── task-selectors.ts
│       │   ├── dependency-validation.ts
│       │   ├── topological-order.ts
│       │   └── implementation-progress.ts
│       ├── assistant/
│       ├── diff/
│       ├── history/
│       ├── progress-sync/
│       └── store/
│
├── services/
│   ├── Existing project service
│   └── mock/
│       ├── task-assistant.ts
│       └── task-progress-sync.ts
│
└── routes/
    └── Existing Task Workspace route
```

These names are illustrative.

Do not create empty files or excessive abstractions.

Reuse shared canvas controls and interaction utilities without coupling the two graph domain models.

Keep dependency validation independent of React Flow.

Keep progress calculation independent of view components.

Keep the simulated CLI boundary independent of actual production transport.

## 93. Performance requirements

Do not load React Flow and Dagre eagerly on unrelated application routes.

Where supported by the existing routing architecture, keep Canvas-specific heavy functionality scoped to the Canvas view.

List and Kanban should not require mounting an invisible React Flow instance.

Requirements:

- Stable memoized task nodes.
- Narrow Zustand selectors.
- Efficient task lookup by ID.
- Efficient prerequisite and dependent lookup.
- Derived implementation order cached appropriately.
- No cycle detection on every pointer delta.
- No Dagre execution during ordinary status changes.
- No whole-artifact persistence on every drag movement.
- No duplicate live task collections.
- No expensive full-graph comparison during ordinary typing.
- Appropriate cleanup of mock subscriptions and async operations.

Support representative larger valid task graphs.

Do not claim a specific FPS, layout latency, or maximum supported graph size without actual measurement.

Do not hide necessary task records as a performance shortcut.

## 94. Accessibility

Implement:

- Accessible Canvas/List/Kanban navigation.
- Meaningful graph-node labels.
- Keyboard-operable task actions.
- Accessible inspector fields.
- Accessible prerequisite selection.
- Semantic List table structure.
- Accessible status-change alternatives to drag-and-drop.
- Visible focus indicators.
- Clear dependency warning announcements.
- Accessible Graph Diff tabs.
- Explicit addition/removal markers.
- Dialog focus management.
- Reduced-motion support.

Do not depend exclusively on color for implementation status, conflicts, or review state.

Do not require mouse dragging for essential task management.

Do not hijack native keyboard input while an inspector field or assistant composer is focused.

## 95. Anti-slop requirements

The approved revised FigCraft design is the implementation target.

Do not introduce:

- Generic React Flow node appearance.
- Random module colors.
- Bright gradient task cards.
- Neon graph edges.
- Huge Kanban cards.
- Excessive badge decoration.
- Decorative status dots.
- Three-dot action menus.
- Three-dot loading animations.
- Generic project-management analytics.
- Fake estimated hours.
- Unapproved task priority scores.
- Unapproved assignee avatars.
- Sprint-management features.
- Team collaboration controls.
- Fake test-passed labels.
- Fake CLI activity logs.
- Fake coding-agent execution.
- Fake synchronization success.
- Artificial implementation progress.
- Per-task implementation prompts.
- Separate Generate code buttons.
- Automatic project deployment.
- An unrelated chatbot redesign.
- Automatic AI task mutation without review.

Preserve the actual compact planning-workspace composition.

Do not redesign Specenter.

---

# Part S — Verification & Completion

## 96. Automated quality checks

Run existing project checks:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Use pnpm check where appropriate.

Resolve genuine failures introduced by F16.

Do not weaken compiler options, lint rules, validation, formatting checks, or existing tests.

Do not add another testing framework unnecessarily.

Use deterministic controlled fixtures.

## 97. Required dependency and domain tests

Verify:

- F15 seed initializes the task artifact once.
- Existing edited tasks are not overwritten by the initial seed.
- Stable task identities remain unique.
- Duplicate display IDs are prevented.
- Cross-project references are rejected.
- Self-dependencies are rejected.
- Duplicate dependencies are rejected.
- Missing prerequisite references are detected.
- Cyclic graph mutations are rejected.
- Multiple valid prerequisites are supported.
- Independent task components remain valid.
- Topological order places prerequisites before dependents.
- Deterministic tie-breaking remains stable.
- Status changes do not arbitrarily reorder the plan.

## 98. Required task-management tests

Verify:

- Add task creates one valid record.
- Empty task titles are rejected.
- Cancel preserves committed data.
- Edit preserves stable identity.
- Duplicate creates a distinct identity.
- Duplicated tasks do not inherit false completion.
- Split preserves applicable incoming and outgoing relationships.
- Split cannot create an invalid graph.
- Replaced task IDs are not silently reused.
- Delete preserves unrelated dependent tasks.
- Deletion does not leave dangling edges.
- Undo restores applicable task identity and relationships.
- Obsolete Undo cannot resurrect a deleted project.
- Dependency dialog Cancel leaves the graph unchanged.
- Apply validates the complete proposed prerequisite set.

## 99. Required Canvas and layout tests

Verify:

- React Flow edges derive from canonical dependencies.
- Dagre receives the actual valid graph.
- Dagre coordinate conversion is correct.
- Node dimensions are represented.
- Layout does not alter dependencies.
- Layout does not change status.
- Existing saved coordinates are restored.
- Manual positioning does not create dependencies.
- Layout failure preserves previous positions.
- One completed layout operation creates one appropriate history entry.
- Task filtering does not create orphaned visible edges.
- Graph count excludes presentation-only group labels.
- Larger representative task graphs remain structurally valid.

## 100. Required status and Kanban tests

Verify:

- Newly generated tasks start in To do.
- Four supported statuses remain exhaustive.
- Needs review does not become a fifth status.
- Status change updates the canonical task.
- Canvas, List, Kanban, and inspector derive the same status.
- Done count is accurate.
- Progress ignores filters and collapsed presentation.
- Empty task collections avoid false 100% progress.
- In review does not count as Done.
- A failed status update preserves recoverable previous state.
- Incomplete prerequisites produce the relevant warning.
- Warning acknowledgment follows the documented progression policy.
- Completing a task does not automatically complete prerequisites.
- Requirements review does not erase implementation progress.

## 101. Required AI proposal tests

Verify:

- Informational assistant output does not mutate tasks.
- Proposed additions are excluded from the live graph.
- Proposal summary counts match actual changes.
- Graph changes preview matches actual proposed relationships.
- Task details preview includes meaningful non-graph content changes.
- Invalid or cyclic proposals are rejected.
- Apply commits a valid complete change set.
- Discard leaves canonical task data unchanged.
- Closing review does not apply the proposal.
- Outdated proposals cannot overwrite newer planning edits.
- Cancellation prevents late results.
- Failed application preserves the current graph.
- Duplicate application is prevented.
- New replacement tasks do not receive fake Done status.
- Unrelated newer status updates remain preserved.
- Conflicting progress on removed or replaced tasks is reviewed.

## 102. Required simulated CLI tests

Verify:

- Valid progress event targets the correct existing task.
- Event cannot create an unknown task.
- Cross-project event is rejected.
- Unsupported status is rejected.
- Duplicate event is ignored.
- Obsolete event cannot overwrite newer accepted progress.
- Accepted event updates all three views.
- Last update source is CLI only for actual accepted mock CLI events.
- Manual updates remain distinguishable.
- Synchronization failure preserves current progress.
- Manual Kanban remains available during simulated disconnection.
- Reconnect navigation uses the documented F17 boundary.
- No real CLI or backend connection is required.

## 103. Required persistence and handoff tests

Verify:

- Task changes persist under the correct project.
- Switching views does not duplicate artifacts.
- Saved data restores correctly.
- Failed saves preserve recoverable input.
- Out-of-order saves cannot overwrite newer accepted data.
- Deleted projects cannot be restored through stale callbacks.
- Material upstream changes trigger relevant review metadata.
- Presentation-only changes do not invalidate requirements.
- Planning Undo does not erase unrelated newer progress.
- Implement with AI readiness derives from actual valid planning data.
- Readiness does not require all tasks to be Done.
- Export navigation remains available for applicable partial artifacts.
- F17 handoff contains actual current artifacts and valid task order.

Do not write superficial tests that merely verify static visible copy.

## 104. Browser verification boundary

Comprehensive browser QA remains assigned to F26.

Do not begin a full browser QA campaign during F16.

Verify pure domain logic, graph projection, layout calculations, persistence, and supported component integration through the existing automated test infrastructure.

Document browser- and device-dependent cases for F26, including:

- Real trackpad two-finger pan without zoom.
- Pinch and Ctrl+Scroll.
- Manual node movement.
- Canvas search and focus.
- Auto layout.
- Minimap.
- Inspector resizing.
- Dependency selection.
- Kanban drag-and-drop.
- Keyboard-accessible status change.
- View switching.
- Theme switching.
- Tablet board navigation.
- Mobile status changes.
- Proposal review and application.
- Implementation dropdown navigation.

Do not claim physical-device verification that was not performed.

Do not claim pixel-perfect visual parity from compilation alone.

## 105. Source coverage verification

Account for all 28 F16 FigCraft frames.

Verify coverage of:

- Default Canvas.
- Selected Canvas.
- Assistant-open Canvas.
- List.
- Selected List.
- Initial Kanban.
- Active Kanban.
- Selected Kanban.
- All Tasks Done.
- Implementation Dropdown.
- Task context menu.
- Add Prerequisite dialog.
- Incoming CLI status update.
- Synchronization Failure.
- Dependency Warning.
- Needs Review.
- Implementation unavailable state.
- Graph Diff review.
- Tablet.
- Mobile Kanban.
- Light and Dark variants.

Document sample inconsistencies and minimal runtime adaptations.

Do not modify the original FigCraft archive.

## 106. Strict scope exclusions

Do not implement:

- Actual AI providers.
- Real coding-agent execution.
- Per-task implementation prompts.
- Specenter CLI executable.
- CLI installation packages.
- Real CLI authorization.
- Project access tokens.
- Actual SSE or WebSocket synchronization.
- Actual local repository access.
- Code generation.
- Terminal execution.
- Test execution against the user's planned application.
- Production deployment.
- Actual billing or usage deductions.
- Database schemas or migrations.
- Durable server jobs.
- Full Implement with AI page.
- Full project prompt generation.
- Full project export workflow.
- ZIP download.
- Production authentication.

Do not:

- Reinitialize Specenter.
- Replace the approved application stack.
- Rebuild previous artifact workspaces.
- Introduce a new canonical project database.
- Reuse Feature Canvas hierarchy semantics for task dependencies.
- Replace Dagre with ELK.
- Introduce separate canonical task collections for the three views.
- Modify original FigCraft archives.
- Upgrade dependencies unnecessarily.
- Require Docker, PostgreSQL, or external credentials.
- Start F17 automatically.

## 107. Acceptance criteria

F16 is complete when:

### Shared workspace

- Existing Main Workspace is reused.
- Canvas, List, and Kanban are functional.
- All views share the same actual task collection.
- Shared inspector works from all three views.

### Dependency planning

- Actual React Flow Task Canvas exists.
- Dagre calculates actual graph positions.
- Prerequisite edges derive from canonical task data.
- Multiple prerequisites are supported.
- Cycles and invalid dependencies are rejected.
- List order derives from topological sorting.
- Manual task management works.
- Task split and deletion preserve graph validity.

### Implementation progress

- Four implementation statuses work.
- Manual Kanban status changes work.
- Progress derives from actual statuses.
- Needs review remains independent.
- Dependency warnings work.
- No implementation progress is fabricated.

### AI and review

- Task-specific mock assistant works.
- AI output does not directly mutate tasks.
- Graph changes and Task details reviews work.
- Actual proposal application is validated.
- Stale proposals cannot overwrite newer work.
- Unrelated newer implementation progress remains preserved.

### CLI prototype boundary

- Simulated progress-event ingestion works.
- Duplicate and obsolete events are handled.
- Actual accepted event provenance is displayed.
- Synchronization failure preserves data.
- Reconnect leads to the appropriate next-phase boundary.
- No real CLI integration is claimed.

### Persistence and design

- Canonical project-owned persistence works.
- Applicable Undo works.
- Actual source review relationships remain recoverable.
- Search and filters work.
- Desktop, Tablet, Mobile, Light, and Dark are implemented.
- Original source archives remain unchanged.
- Relevant automated checks pass.

### F17 handoff

- Implementation dropdown works.
- Implement with AI readiness follows actual planning completeness.
- Export project remains available according to artifact availability.
- Current project context and task graph are ready for F17.
- Full project-level implementation and export remain deferred.

Only mark criteria verified when the corresponding evidence exists.

## 108. Completion report and F17 handoff

Create:

```text
docs/frontend/F16-handoff.md
```

Record concisely:

- Actual Task Workspace route and active-view contract.
- Reused Main Workspace components.
- Exact FigCraft references.
- Canonical task schema.
- Stable ID allocation.
- Task grouping.
- Dependency direction and invariants.
- Cycle-detection implementation.
- Topological ordering implementation.
- React Flow custom node and edge implementation.
- Dagre layout configuration.
- Coordinate-conversion behavior.
- Canvas interaction reuse.
- Shared inspector.
- Task creation, editing, duplication, splitting, and deletion.
- Prerequisite dialog behavior.
- Dependency-warning and override policy.
- Four implementation statuses.
- Kanban interaction behavior.
- Progress calculation.
- Separation of plan revisions and progress updates.
- Requirement-review behavior.
- Search and filter semantics.
- Task Assistant contract.
- Graph Diff and Task details review.
- Proposal application and progress-conflict policy.
- Undo and revision-history behavior.
- Canonical persistence.
- Simulated CLI event contract.
- Event ordering and duplicate-event handling.
- Synchronization failure recovery.
- Implementation dropdown.
- Implement with AI readiness policy.
- Export availability policy.
- Exact F17 navigation and data contracts.
- Actual quality-check results.
- Genuine unresolved limitations.
- Browser-dependent cases assigned to F26.

Clearly distinguish:

- Verified implementation.
- Implemented behavior not yet independently browser-verified.
- Simulated CLI functionality.
- Intentionally deferred backend or F17 functionality.
- Genuine blockers.
- Non-blocking limitations.

Do not duplicate this entire prompt in documentation.

Do not manufacture another hardening phase for minor stylistic preferences or functionality intentionally assigned to F17 or F26.

Stop after completing F16.

The next task is F17 — Implement with AI, Project-Level CLI Handoff, Project Prompt & Multi-Artifact Export.

Implement a reliable Task Workspace with a valid dependency graph, one canonical task collection, accurate implementation progress, transparent planning proposals, and a coherent project-level implementation handoff. Do not substitute a generic project-management dashboard or create per-task coding-agent prompts.
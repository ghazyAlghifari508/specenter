# F17 — Implement with AI, Project-Level CLI Handoff, Implementation Prompt & Multi-Artifact Export

## 1. Objective

Implement Specenter's complete Implement with AI and Export Project experiences based on the latest approved FigCraft designs.

Continue directly from the Task Workspace and Implementation dropdown established during F16.

This task completes the core project-planning workflow.

Implement:

- Dedicated Implement with AI page.
- Dedicated Export Project page.
- Shared project-level handoff layout.
- Actual planning-artifact availability summary.
- Initial CLI setup presentation.
- Returning-user presentation.
- Simulated project authorization states.
- Simulated workspace connection states.
- Project-level implementation prompt.
- Expanded implementation prompt view.
- Functional clipboard actions.
- Open Kanban navigation.
- Artifact selection.
- Markdown package export.
- Single Markdown export.
- Individual artifact download.
- Dynamic package preview.
- Read-only file content preview.
- Edit in workspace navigation.
- Actual browser-generated ZIP files.
- Actual Markdown file downloads.
- Export-ready presentation.
- Export validation and recovery.
- Unsaved-change handling.
- Pending AI proposal exclusion.
- Partial project export.
- Desktop, Tablet, Mobile, Light, and Dark appearances.

The resulting frontend must provide operational clipboard and file-export functionality.

CLI authorization, local workspace connectivity, and external progress synchronization remain simulated.

Do not claim that an actual Specenter CLI is installed, authenticated, connected, or operational.

Specenter is a software-planning product.

It does not execute implementation tasks, generate the user's application code, deploy applications, or operate external coding agents during this frontend phase.

## 2. Inspect the existing implementation

Before modifying anything, inspect the actual repository and completed implementation handoffs.

Required references:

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
docs/frontend/F16-handoff.md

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

Resolve actual repository paths where they differ from these suggestions.

Identify:

- Canonical project identity and lifecycle.
- Existing authenticated frontend route boundary.
- Main Workspace navigation.
- F16 Implementation dropdown.
- Existing implementation-readiness selector.
- Actual Discovery and Tech Stack context.
- Canonical Feature Canvas hierarchy.
- Current committed PRD.
- PRD Markdown serializer.
- Current committed Acceptance Criteria.
- AC Markdown serializer.
- Current canonical Task Plan.
- Stable task identifiers.
- Dependency validation and topological sorting.
- Actual implementation progress.
- Requirement-review metadata.
- Existing unsaved-change behavior.
- Existing pending-proposal behavior.
- F16 simulated CLI progress-event contract.
- Existing clipboard and browser download utilities.
- Appearance and shared UI primitives.

Do not recreate F10–F16 functionality.

Do not establish another project-data store.

Do not copy current PRD, AC, or Tasks data into independently writable export-specific artifact records.

If a required prerequisite is missing, implement only the minimum compatible extension needed by F17 and document it.

Preserve unrelated changes and original FigCraft archives.

## 3. Authoritative FigCraft references

Primary source:

```text
design/figcraft/user.figcraft

08 · Implement & Export
Page ID: 44903
```

The inspected page contains 14 Light and 14 Dark top-level frames.

### Implement with AI

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| Initial Setup | 44904 | 63616 | 1440 × 900 |
| Returning User | 44954 | 63666 | 1440 × 900 |
| Project Access Confirmed | 45002 | 63714 | 1440 × 900 |
| Expanded Project Prompt | 45049 | 63761 | 1440 × 900 |
| CLI Setup States & Handoff Feedback | 45085 | 63797 | 1100 × 531 |
| Tablet | 45348 | 64058 | 768 × 1024 |
| Mobile | 45393 | 64103 | 390 × 844 |

### Export Project

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| All Artifacts Selected | 45120 | 63831 | 1440 × 900 |
| Selected Artifacts | 45168 | 63879 | 1440 × 900 |
| Single Markdown | 45216 | 63927 | 1440 × 900 |
| File Content Preview | 45264 | 63975 | 1440 × 900 |
| Export Ready | 45294 | 64004 | 1440 × 900 |
| Export Validation & Recovery | 45312 | 64022 | 960 × 519 |
| Mobile | 45418 | 64128 | 390 × 844 |

### Reusable components

```text
44859 — 17 · Implementation & Export Revised Components (P15)

44863 — Implementation/Project Context Summary
44873 — Implementation/CLI Setup Snippet
44879 — Export/Simplified Package Tree
44887 — Implementation/Project Prompt Card
44897 — Implementation/Open Kanban Bar
```

Inspect actual node content, typography, spacing, fills, borders, layout measurements, component overrides, and Dark counterparts.

If a newer owner-approved revision exists, locate its equivalent references.

Do not implement reference sheets as independent application routes.

Do not use reference artboard heights as fixed CSS application heights.

## 4. Source precedence and conflict resolution

Preserve the approved revised design.

Apply the existing global ZERO DOTS requirement.

The source contains decorative middle-dot separators and shortened preview text.

Use the approved dash separators for metadata.

Preserve functional punctuation, Markdown syntax, code content, checkboxes, and file-tree characters.

Do not treat ordinary sentence punctuation or intentional textual truncation as prohibited decorative status dots.

### One project prompt

The source contains a shorter collapsed implementation prompt and a more complete expanded implementation prompt.

These are two presentations of the same project-level handoff concept.

Use one canonical complete prompt.

The collapsed presentation may preview or truncate its content.

The expanded presentation reveals the complete prompt.

Copy prompt must always copy the same complete canonical prompt.

Do not generate one incomplete prompt for the collapsed state and another incompatible prompt for the expanded state.

### Single selected artifact

The Selected Artifacts artboard retains Markdown package (.zip) in its format control while its footer displays Download Markdown.

Resolve this inconsistency.

When exactly one artifact is selected, use direct Markdown download as the default effective output.

The format control, preview, filename, file count, footer, and download action must agree with the actual effective output.

Do not show Download Markdown and silently generate a ZIP.

### Frontend-only CLI behavior

The source describes the intended future CLI product behavior.

It does not establish an existing CLI package, executable command syntax, authentication protocol, or backend API.

Do not invent these implementation details.

Implement the approved visual states through an explicitly simulated frontend contract.

## 5. Technology constraints

Continue using:

- TanStack Start.
- TanStack Router.
- React and TypeScript.
- Tailwind CSS v4.
- Base UI.
- Lucide React.
- TanStack Query.
- Zod.
- Existing Geist Variable and Geist Mono Variable fonts.
- Existing appearance mechanism.
- Existing Vitest, Oxlint, and Oxfmt tooling.

Consult Context7 and installed package definitions for relevant version-specific APIs.

Verify the existing:

- Routing and validated search-state conventions.
- Query and asynchronous mutation APIs.
- Tiptap Markdown serialization boundary.
- Clipboard support.
- Browser Blob and object URL behavior.
- Existing compression or ZIP dependencies.

If Context7 is unavailable, use official documentation and local dependency inspection.

Do not upgrade unrelated packages.

### ZIP dependency

Inspect the current dependency inventory first.

Reuse an existing suitable browser-compatible ZIP utility if one is already available.

If none exists, a small maintained browser-compatible library such as fflate is an acceptable implementation direction.

Verify its actual stable version, compatibility, license, browser support, and available APIs before installing it.

Do not install several compression libraries for the same task.

Do not manually implement a complex ZIP binary format unless there is a compelling documented reason.

Keep ZIP-specific code lazy-loaded or scoped to the export operation.

Do not require a Node.js server, external API, cloud storage, or operating-system compression utility to generate downloadable files.

---

# Part A — Project Handoff Routes and Layout

## 6. Routing

Reuse the existing authenticated project route architecture.

Connect the two actions established during F16:

```text
Implementation
├── Implement with AI
└── Export project
```

Illustrative route structure:

```text
/projects/$projectId/implement
/projects/$projectId/export
```

These are suggested URLs, not URLs defined by FigCraft.

Use actual repository conventions.

Preserve the stable project ID throughout both experiences.

Do not create a new project when entering either page.

Resolve the current project through the existing canonical project service.

Handle missing, deleted, archived, or otherwise unavailable projects using the established lifecycle policy.

Do not restore deleted projects from stale export selections or cached implementation prompts.

### Route guards

Implement with AI availability must use the actual F16 planning-readiness contract.

Export project availability must remain independent from complete implementation readiness.

A project with a valid PRD but no Tasks must still be able to export its PRD.

Direct URL navigation must enforce the same applicable readiness rules as the Implementation dropdown.

Do not rely only on disabled menu styling.

## 7. Dedicated project topbar

Use:

```text
44905 — Implement with AI Project Topbar
45121 — Export Project Topbar
```

Reference height: 52px.

Approved composition:

```text
Specenter / Fintrack                  Back to workspace
```

Use the actual project name.

Preserve the source brand treatment, compact typography, alignment, and border.

Do not render:

- Public navigation.
- Public footer.
- Dashboard sidebar.
- Main Workspace navigation rail.
- PRD / AC / Tasks artifact tabs.
- Unrelated account-management navigation.

These are dedicated project handoff pages.

Reuse a shared project-handoff topbar between Implement with AI and Export Project.

### Back to workspace

Return to the actual originating project workspace.

Where a valid previous task view is available, preserve it.

For example, entering Implement with AI from Task List should not necessarily return the user to a reset Canvas view.

If no originating view is available, use the established safe project workspace destination.

Do not use uncontrolled browser history as the only navigation mechanism.

Directly opened pages must still provide a valid same-project return path.

## 8. Layout geometry

Implement with AI Desktop:

- Topbar: 52px high.
- Outer content region: 840px reference width.
- Main inner content: 800px reference width.
- Project Context Summary: 520 × 42px.
- CLI Setup Snippet: 560 × 144px.
- Project Prompt Card: 680 × 227px in collapsed reference.
- Expanded prompt region: 800 × 340px in its reference.
- Open Kanban bar: 800 × 64px in the main product artboard.

Export Project Desktop:

- Topbar: 52px high.
- Outer content region: 920px reference width.
- Main content: 880px reference width.
- Artifact selection and package preview region: 880 × 214px.
- Package Preview reusable component: approximately 340 × 171px.
- Export footer: 880 × 34px.

These are source measurements.

Use fluid width, appropriate maximum-width constraints, responsive padding, and natural content height.

Do not force the text content into a fixed-height card if the actual project name or prompt is longer.

Keep the layout compact and source-faithful.

Do not turn the handoff pages into generic SaaS landing pages.

---

# Part B — Implementation Readiness and Context

## 9. Readiness contract

Reuse the canonical readiness selector established during F16.

A project-level implementation handoff should be eligible when the current planning artifacts form a coherent implementation plan.

Evaluate applicable:

- Valid project identity.
- Confirmed project context.
- Selected technology information.
- Valid committed PRD.
- Valid committed Acceptance Criteria.
- Meaningful committed task collection.
- Valid prerequisite relationships.
- Acyclic dependency graph.
- Relevant unresolved upstream review requirements.
- Meaningful unsaved editing conflicts.

Use actual existing progression rules.

Do not create contradictory independent readiness algorithms in F16 and F17.

### Readiness is not progress

Do not require all tasks to be Done.

A valid project with twelve tasks, all in To do, can be ready for implementation.

A project with every task marked Done can still require review after its source requirements change.

Do not use implementation percentage as the sole readiness signal.

### Readiness failure

When the task plan is incomplete or invalid:

- Explain the actual missing prerequisite.
- Preserve all existing planning artifacts.
- Provide a valid return-to-workspace action.
- Keep applicable export functionality available.

Do not silently generate missing requirements to make the project appear ready.

Do not fabricate AI usage restrictions.

## 10. Project Context Summary

Use:

```text
44863 — Reusable Project Context Summary
44918 — Initial Setup instance
44968 — Returning User instance
45016 — Project Access Confirmed instance
```

Approved source inventory:

```text
PRD                 Available
Acceptance Criteria Available
Tasks               12 tasks
```

Derive actual values.

The task count comes from the committed canonical task collection.

Do not count pending proposed tasks.

Do not count abandoned task creation drafts.

Do not hardcode twelve tasks.

Availability must reflect actual artifact state.

The source does not display Discovery, Tech Stack, or Feature Canvas as extra export-style cards.

Keep their relevant context available internally without adding unrelated summary widgets.

Do not add a large project-readiness percentage, artificial quality score, or analytics section.

---

# Part C — Implement with AI

## 11. Initial Setup page

Use:

```text
44904 — Initial Setup / Light
63616 — Initial Setup / Dark

44914 — Main Content
44915 — Page Heading
44918 — Project Context Summary
44928 — Setup Section Heading
44931 — CLI Setup Snippet
44937 — Copy Prompt Section Heading
44938 — Implementation Prompt Card
44948 — Track Implementation Progress
```

Approved heading:

"Implement with AI"

Approved supporting copy:

"Use your project plan with your coding agent."

Preserve the two-step composition.

```text
1. Set up Specenter CLI

   [CLI setup instructions]

2. Copy the implementation prompt

   [Implementation prompt card]

Track implementation progress
                                    Open Kanban
```

Do not introduce a third step for selecting an AI model.

Do not introduce an installation wizard with invented terminal commands.

Do not introduce separate instructions for every task.

Do not add additional model-specific prompt cards.

## 12. CLI Setup Snippet

Use:

```text
44873 — Reusable CLI Setup Snippet
44931 — Product Instance

44933 — Specenter CLI setup
44935 — Copy setup instructions
44936 — Setup instruction content
```

Preserve the actual source component anatomy:

- Compact heading.
- Copy setup instructions action.
- Readable instruction content.
- Appropriate monospace treatment where established by the source.

The source describes four conceptual steps:

1. Access Specenter CLI in the local coding workspace.
2. Authenticate the Specenter account.
3. Connect the local folder to the current project.
4. Retrieve PRD, Acceptance Criteria, and Tasks.

Use the actual current project name in applicable text.

### Critical restriction

The frontend phase does not establish an operational CLI.

Do not invent:

```text
npm install -g specenter-cli
npx specenter init
specenter login
specenter connect
specenter pull
specenter task update
```

These examples are prohibited invented command syntax, not implementation instructions.

Do not display fake API keys, access tokens, executable installation links, authorization URLs, or terminal output.

Do not copy fictional shell commands to the user's clipboard.

Use the approved conceptual setup instructions.

Add a concise prototype clarification in the appropriate setup context indicating that actual CLI connectivity is not available in the current frontend implementation.

Do not turn the clarification into a large intrusive development banner.

### Functional boundary

Copy setup instructions copies actual instructional text.

It does not:

- Install a CLI.
- Open a terminal.
- Authenticate an account.
- Access local folders.
- Connect a repository.
- Issue a token.
- Change implementation progress.

## 13. Copy setup instructions

Use the existing clipboard utility if suitable.

Requirements:

- Copy the complete setup instructions.
- Include the actual current project context.
- Preserve meaningful line breaks.
- Do not copy truncated visible text.
- Do not include hidden UI labels or decorative icons.
- Do not copy actual or fictional credentials.
- Handle clipboard rejection.
- Show success feedback only when the copy operation succeeds.

Use the browser Clipboard API through a real user-initiated interaction.

If clipboard access is unavailable, provide a minimal selectable-text fallback.

Do not claim success based solely on a button click.

The approved feedback reference:

```text
45087 — Setup instructions copied
```

Use temporary success feedback through the existing toast convention.

Do not leave a permanent success message covering subsequent controls.

## 14. Returning User page

Use:

```text
44954 — Returning User / Light
63666 — Returning User / Dark

44964 — Main Content
44981 — Collapsed Setup Row
44986 — Implementation Prompt Card
44996 — Open Kanban Bar
```

Source supporting copy includes the current implementation progress.

Example:

"Resume implementation with your coding agent — 4 of 12 tasks done."

Derive progress using the F16 canonical progress selector.

Do not persist a separate returning-user progress counter.

The setup section is collapsed by default for the appropriate returning-user state.

Approved action:

"Show setup"

Opening Show setup must reveal the actual setup instructions.

Do not reset the project or start simulated authentication merely because setup instructions were expanded.

### Returning-user definition

The source does not fully define how a returning user is detected.

Use a minimal project-scoped frontend policy.

For example:

- Track whether the implementation handoff has previously been opened or setup instructions reviewed.
- Use actual existing implementation progress when displaying the resume description.
- Keep the returning-user preference separate from simulated connection authorization.

Opening the page previously does not prove that a real local coding workspace is connected.

Do not infer confirmed CLI authorization from task progress.

Document the implemented returning-user policy.

## 15. Project Access Confirmed

Use:

```text
45002 — Project Access Confirmed / Light
63714 — Project Access Confirmed / Dark

45029 — Confirmed Access Row
45030 — Access Confirmation
45031 — View setup
```

The approved source displays a checkmark and confirmation for the current project.

The frontend prototype may render this visual state only after an explicit successful mock authorization outcome.

Use actual project identity in the displayed message.

Maintain clear distinction between simulated confirmation and genuine authorization.

Do not show the confirmed-access state merely because:

- Setup instructions were copied.
- The project prompt was copied.
- The page was opened twice.
- A task was manually marked Done.
- The user selected Open Kanban.
- A fixed timer elapsed without an operation result.

View setup must reveal the existing instructions.

It must not automatically clear the confirmed mock state.

---

# Part D — Simulated CLI Connection Lifecycle

## 16. Reuse F16 progress integration

F16 established the frontend-only task progress-event boundary.

Reuse it.

F17 establishes the corresponding simulated workspace-connection experience.

Do not implement a second progress-event service.

Do not create separate canonical Kanban progress.

The frontend mock connection contract should remain suitable for replacement by a future real backend integration.

No production transport or protocol is selected by this task.

## 17. Connection state model

Use a small validated frontend model.

Illustrative direction:

```ts
type MockCliConnectionState =
  | 'not-connected'
  | 'awaiting-authorization'
  | 'authorized'
  | 'authorization-failed'
  | 'expired'
  | 'project-mismatch'
```

An associated record may contain:

```ts
type MockCliConnection = {
  projectId: string
  state: MockCliConnectionState
  connectedProjectId?: string
  lastCheckedAt?: string
  simulated: true
}
```

Adapt to the actual F16 integration contract.

Do not create speculative production session or token schemas.

Do not store real credentials.

Keep this state distinct from the existing application login session.

A signed-in Specenter web user is not necessarily an authorized local CLI workspace.

A simulated connection state is not evidence of a real connection.

## 18. CLI setup state references

Use:

```text
45085 — CLI Setup States & Handoff Feedback / Light
63797 — Dark counterpart
```

Actual source states:

| Node | State | Action |
|---|---|---|
| 45087 | Setup instructions copied | Temporary confirmation |
| 45091 | Awaiting project authorization | Check status |
| 45097 | Authorization failed | Retry setup |
| 45103 | CLI connection expired | Reconnect |
| 45109 | Project mismatch | Switch project |
| 45115 | Prompt copied | Temporary confirmation |

Implement these as meaningful state presentations.

Do not render all six messages simultaneously.

Do not create six separate product routes.

Use existing neutral feedback and recovery primitives.

Avoid decorative status dots.

## 19. Awaiting project authorization

Approved source heading:

"Awaiting project authorization"

Action:

"Check status"

Use the existing mock-provider boundary.

Check status must resolve the appropriate current simulated connection state.

Do not fabricate real external authorization.

In a normal frontend-only environment without a configured real integration, represent the unavailable real connection honestly.

Deterministic test scenarios may supply successful, pending, failed, or mismatched simulated results.

Do not expose developer-only scenario selectors in the production-facing UI.

Prevent overlapping status-check operations.

Use an actual operation identity so stale responses cannot authorize the wrong project.

## 20. Authorization failed

Approved heading:

"Authorization failed"

Action:

"Retry setup"

Preserve the current project.

Preserve existing setup and prompt state.

Retry setup must invoke the appropriate simulated recovery boundary or reopen the required setup context.

Do not delete planning artifacts.

Do not reset implementation progress.

Do not log the user out of the web application solely because a simulated CLI authorization failed.

Do not invent an OAuth login endpoint or local authentication callback.

## 21. CLI connection expired

Approved heading:

"CLI connection expired"

Action:

"Reconnect"

Connect the F16 simulated synchronization-failure action to this state.

Preserve previously accepted implementation statuses.

Reconnect must use the correct project-scoped mock operation.

Do not generate a new project access token.

Do not claim a real expired token exists.

Manual Kanban editing remains available.

Export remains available.

Copy prompt remains available for valid planning data, subject to the appropriate truthful frontend-only handoff guidance.

## 22. Project mismatch

Approved heading:

"Project mismatch"

Action:

"Switch project"

The state represents a simulated local workspace associated with a different project.

Use actual project identities where available.

Do not automatically replace the current browser project with another project.

Do not overwrite the other project's task plan.

The recovery action must resolve the mismatch through the mock connection boundary.

Do not automatically authorize the requested project without an explicit corresponding simulated result.

Do not allow a progress event intended for another project to update the current project's tasks.

## 23. Cancellation and stale-result protection

Every asynchronous mock connection operation must belong to:

- Current project identity.
- Current operation identity.
- Relevant connection state.

Ignore obsolete results after:

- Project switching.
- Project deletion.
- Operation cancellation.
- A newer connection attempt.
- Relevant route teardown.

Do not let an old project's successful simulated authorization appear as confirmation for the newly opened project.

Do not use indefinite polling during the frontend-only phase.

Clean up timers and operation resources.

The actual production connection mechanism belongs to a later backend implementation.

---

# Part E — Canonical Project Implementation Prompt

## 24. Prompt architecture

The implementation prompt is project-level.

It instructs an external coding agent to work from the approved Specenter planning artifacts.

It is not:

- A separate generated prompt for every task.
- The code of the planned application.
- An executable shell script.
- An autonomous coding agent.
- A hidden system prompt.
- A real LLM generation request.

Use a deterministic local prompt builder.

A suitable conceptual boundary:

```ts
buildProjectImplementationPrompt(context)
```

The builder receives the actual current project's validated handoff context.

Do not call AI simply to build this standard implementation instruction.

Do not deduct AI usage.

Do not hardcode Fintrack.

Do not confuse the project's selected implementation stack with Specenter's own internal stack.

## 25. Source prompt requirements

Use:

```text
44887 — Reusable Project Prompt Card
44892 — Collapsed Prompt Content

45049 — Expanded Project Prompt
45075 — Complete Expanded Prompt Content
```

The complete expanded source establishes these instructions:

- Implement the actual project using its approved planning artifacts.
- Retrieve the current PRD, Acceptance Criteria, and structured implementation tasks.
- Understand project requirements, selected technologies, scope boundaries, and dependencies.
- Inspect current implementation statuses.
- Avoid repeating completed work unnecessarily.
- Follow a valid dependency-respecting implementation order.
- Confirm prerequisites before starting a task.
- Update task progress through the CLI when the integration is available.
- Verify relevant acceptance criteria before declaring completion.
- Do not mark tasks Done when required verification has failed or is incomplete.

Preserve these requirements.

Do not expand the prompt into an unrelated massive generic coding-agent instruction.

The source establishes a concise project handoff, not an entire alternative implementation plan.

## 26. Frontend-only prompt handling

The intended source prompt assumes a configured operational CLI.

The current frontend implementation cannot provide that integration.

Preserve the intended future CLI handoff concept without copying instructions that falsely assume the CLI is currently operational.

Use a minimal conditional distinction:

- If an actual configured Specenter CLI is available in a future integration, retrieve artifacts and synchronize statuses through it.
- Otherwise, use the exported planning Markdown files supplied by the user and report implementation progress for manual tracking.

The current frontend mock authorization state must not be treated as evidence of actual CLI availability.

Do not generate invented CLI commands.

Do not instruct the coding agent to execute commands that have not been defined by the product.

Do not tell the coding agent that it has already retrieved project files when no retrieval has occurred.

### Illustrative canonical prompt

Use the actual project name and source-aligned wording.

A suitable frontend-compatible direction:

```text
Implement the [project name] project using its approved
Specenter planning artifacts.

Retrieve the current PRD, acceptance criteria, and
structured implementation tasks through the configured
Specenter CLI, if available. Otherwise, use the exported
planning files provided with this instruction.

Read and understand the project requirements, selected
technology stack, scope boundaries, and task dependencies
before beginning implementation.

Inspect the existing implementation and task statuses.
Avoid repeating completed work unnecessarily. Follow a
valid dependency-respecting implementation order and
confirm required prerequisites before starting each task.

Verify the relevant acceptance criteria using checks
appropriate to the task. Do not mark a task done if its
required verification has failed or remains incomplete.

Synchronize task progress through the configured CLI
when available. Otherwise, report status updates using
the stable task identifiers for manual tracking.
```

This is a source-aligned implementation recommendation, not a new source-extracted paragraph.

Keep the final prompt concise and appropriate to the actual product.

## 27. Current project context

The prompt must identify the actual project.

Use meaningful current project context where necessary.

Do not fabricate:

- Repository URL.
- Local project folder.
- Operating system.
- Coding agent.
- Framework versions.
- Deployment destination.
- Installed CLI.
- Existing application files.
- Completed implementation checks.

Do not include secrets, access tokens, user account credentials, or private application configuration in the prompt.

Do not expose raw unrelated conversation history.

The approved planning artifacts remain the authoritative implementation specification.

Do not embed a second independently generated full PRD, AC collection, and task list inside the prompt.

The exported planning files provide that content.

### Pending changes

The prompt must not direct the coding agent to implement unaccepted AI proposals.

Resolve meaningful unsaved planning conflicts according to the existing readiness policy.

Do not describe an outdated task plan as current without appropriate review.

## 28. Implementation Prompt Card

Use:

```text
44938 — Initial Setup Prompt Card
44986 — Returning User Prompt Card
45033 — Access Confirmed Prompt Card
44887 — Reusable Component
```

Reference size: 680 × 227px.

Approved anatomy:

```text
Implementation prompt                 Expand
────────────────────────────────────────────

[Prompt content preview]

────────────────────────────────────────────
One project-level prompt for your coding agent

                                  Copy prompt
```

Preserve:

- Header.
- Expand action.
- Readable prompt preview.
- Footer.
- Copy action.
- Compact source styling.

Use the actual canonical prompt as the preview source.

Do not maintain a separately hardcoded preview string that can become inconsistent with copied content.

Long project names and long prompt content must wrap or truncate predictably without obscuring controls.

Do not add:

- Regenerate prompt.
- Model selection.
- Prompt quality score.
- Prompt marketplace.
- Edit prompt with AI.
- Per-task prompt tabs.
- Code execution controls.

## 29. Expanded Project Prompt

Use:

```text
45049 — Expanded Project Prompt / Light
63761 — Expanded Project Prompt / Dark

45073 — Expanded Prompt Heading
45074 — Expanded Content Region
45075 — Prompt Body
45077 — Copy prompt
```

The source replaces the ordinary setup/prompt composition with a focused expanded prompt presentation while retaining project context and Open Kanban access.

Implement the actual expanded state.

Do not display the entire expanded prompt as a small unreadable tooltip.

Do not stack duplicate collapsed and expanded prompt cards.

The user must be able to return to the normal setup view.

The source does not establish a complete dedicated Collapse control.

Use the smallest source-consistent return action and document its placement.

Expanded and collapsed states consume the same canonical prompt.

Changing appearance or expanding the prompt must not regenerate different instructions.

## 30. Copy prompt

Copy the complete canonical implementation prompt.

Requirements:

- Same content from collapsed and expanded states.
- Correct actual project name.
- Complete instructions.
- Preserved line breaks.
- No truncation.
- No fake command syntax.
- No authentication credentials.
- No invisible UI metadata.

Copying the prompt must not:

- Change task statuses.
- Mark implementation started.
- Mark implementation completed.
- Connect the CLI.
- Create a new project.
- Deduct AI usage.
- Trigger actual coding activity.

Use actual clipboard operation success to display feedback.

Reference:

```text
45115 — Prompt Copied feedback
```

The source mentions Claude Code, Codex, Cursor, Google Antigravity, OpenCode, and GitHub Copilot as examples of external coding agents.

These are informational examples.

Do not present them as individually integrated providers.

Do not redirect or send project content to any external provider automatically.

## 31. Open Kanban

Use:

```text
44897 — Reusable Open Kanban Bar
44948 — Initial Setup instance
44996 — Returning User instance
45043 — Access Confirmed instance
45079 — Expanded Prompt instance
```

Approved heading:

"Track implementation progress"

Approved action:

"Open Kanban"

Navigate to the actual F16 Kanban view for the same project.

Use the established route or validated view-state contract.

Do not generate a new Kanban artifact.

Do not reset implementation status.

Do not mark the CLI connected.

The source's supporting text describes intended CLI status synchronization.

Use concise truthful wording that distinguishes current manual/mock progress tracking from the future real CLI integration.

Manual status editing must remain usable without CLI connectivity.

---

# Part F — Export Project

## 32. Export Project page

Use:

```text
45120 — All Artifacts Selected / Light
63831 — Dark counterpart

45130 — Main Content
45131 — Heading Region
45134 — Artifact Selection and Format
45163 — Divider
45164 — Export Footer
```

Approved heading:

"Export project"

Supporting copy:

"Download your planning files."

Preserve the source two-region composition:

```text
Include in export             Package preview

[✓] PRD                        project-name/
[✓] Acceptance Criteria         ├── prd.md
[✓] Tasks                       ├── acceptance-criteria.md
                                └── tasks.md

Format
Markdown package (.zip)

─────────────────────────────────────────────

3 files — Markdown package          Download ZIP
```

Use actual availability and current project identity.

Do not add dashboard metrics, marketing content, extra file types, cloud-sharing options, or automatic deployment features.

## 33. Artifact inventory

The approved project export includes exactly three selectable planning artifacts.

| Artifact | Package filename |
|---|---|
| PRD | prd.md |
| Acceptance Criteria | acceptance-criteria.md |
| Tasks | tasks.md |

Do not add separate default export checkboxes for:

- Discovery answers.
- Technology stack.
- Feature Canvas.
- Conversation history.
- AI proposals.
- Version History.
- Account information.
- Implementation prompt.
- CLI configuration.
- Database schema.
- Generated application code.

The current source supports three planning files.

Relevant confirmed project context may be included within appropriate document content according to the existing serializer contract.

Do not silently expand the package inventory.

## 34. Artifact availability

Resolve availability through the canonical project service.

An artifact is not available merely because a route exists.

Distinguish:

- Valid committed artifact.
- Valid but incomplete artifact.
- Artifact not generated.
- Artifact loading.
- Artifact retrieval failure.
- Invalid data requiring recovery.

Use the existing product lifecycle policy.

Export all available artifacts by default.

Unavailable artifacts must be clearly identified and unavailable for selection.

Do not create empty Markdown files and pretend missing artifacts were generated.

Do not disable every available export because one artifact is unavailable.

If Tasks have not been generated, PRD and Acceptance Criteria remain exportable.

## 35. Selection behavior

The selection controls must update actual export configuration.

Support:

- Selecting available artifacts.
- Deselecting selected artifacts.
- Selecting a single artifact.
- Selecting multiple artifacts.
- No artifact selected.

Use accessible checkbox controls.

Preserve the source compact label and filename treatment.

Do not render checkbox glyphs as inert text.

The visible selected artifact count must derive from the actual selected available artifact identities.

Changing selection must update:

- Effective output format.
- Package preview.
- File count.
- Filename.
- Download button.
- Validation state.
- Read-only preview availability.

Do not generate file bytes unnecessarily for every checkbox change.

Build a lightweight derived export manifest first.

## 36. Export formats

Approved formats:

```text
Markdown package (.zip)
Single Markdown (.md)
```

### Markdown package

For multiple selected artifacts:

- Create a valid ZIP archive.
- Include one Markdown file per selected artifact.
- Use the source-supported project directory structure.

### Single Markdown

For one or more selected artifacts:

- Produce one Markdown file.
- Include only the selected artifact contents.
- Preserve their logical order.

### One selected artifact

The source Selected Artifacts footer explicitly establishes direct Markdown output.

Use that behavior as the default for one selected artifact.

Synchronize the effective format control and actual download action.

Do not create a misleading one-file ZIP presentation unless an explicit future approved format behavior supports it.

When returning from one selected artifact to several, restore a coherent previously selected multi-artifact format or the default ZIP format.

Document the exact selection/format transition policy.

Do not add PDF, DOCX, HTML, JSON, CSV, or proprietary export formats.

---

# Part G — Export Snapshot and Serialization

## 37. One coherent export snapshot

Export must use a coherent project snapshot.

Do not independently fetch PRD, AC, and Tasks at different times during ZIP construction without checking their relevant identities and revisions.

A suitable boundary:

```ts
type ProjectExportSnapshot = {
  projectId: string
  projectName: string
  selectedArtifacts: ArtifactKind[]
  format: ExportFormat
  artifactRevisions: ArtifactRevisionMap
  files: ExportFile[]
}

type ExportFile = {
  artifactKind: ArtifactKind | 'combined'
  path: string
  content: string
}
```

Adapt to the actual application architecture.

Do not create a second writable project database.

Build the snapshot from actual selected committed artifacts.

The snapshot must remain immutable during one preview or download operation.

Preview, Copy Markdown, and the associated download must use the same generated content.

If source artifacts change, detect the changed revisions before starting a new export.

Do not silently show a preview of old content and download newer different content under the same operation.

## 38. PRD serialization

Reuse the F14 canonical Markdown serializer.

Do not introduce another incompatible PRD conversion engine.

Export actual committed document content.

Preserve supported:

- Document title.
- Headings.
- Paragraphs.
- Lists.
- Links.
- Tables.
- Dividers.
- Applicable text formatting.
- Requirement context where already represented.

Do not export raw Tiptap JSON as a Markdown file.

Do not scrape the rendered editor DOM.

Do not serialize the initial generation seed when an edited current document exists.

Do not discard table rows or cells.

If the existing Markdown conversion cannot preserve a supported rich-text feature without loss, retain the documented compatible fallback or identify the limitation.

Do not claim lossless serialization when it has not been established.

Keep the export serializer independent from mounting a live document editor wherever the existing architecture permits.

## 39. Acceptance Criteria serialization

Reuse the F15 structured Markdown serializer.

Export actual committed criteria.

Organize content according to canonical module and feature grouping.

Include applicable:

- Stable criterion display IDs.
- Criterion titles.
- Given conditions.
- When events.
- Then outcomes.
- Additional And conditions.
- Source requirement references.
- Relevant unresolved-link information.

Do not omit a criterion because:

- Its module is collapsed.
- Search does not match it.
- A filter hides it.
- It is outside the visible viewport.

Do not include uncommitted inline editing buffers.

Do not include pending proposed criteria.

Do not fabricate source PRD references.

## 40. Task serialization

Use the actual F16 canonical task plan.

The source file preview establishes:

```text
Recommended implementation order

Task ID
Task title
Phase
Prerequisites
Scope
References
```

The exported task file must be sufficiently complete for the intended project-level coding-agent handoff.

Include applicable:

- Project name.
- Task display IDs.
- Actual recommended implementation order.
- Implementation group or phase.
- Task title.
- Objective.
- Implementation scope.
- Actual prerequisite task IDs.
- Related requirement and criterion references.
- Verification requirements.
- Current implementation status.
- Relevant requirement-review warnings.

Use stable task identities consistently.

Do not use arbitrary array order when the dependency-aware order is available.

Reuse the existing F16 topological-sort implementation.

Do not regenerate the graph from visual node coordinates.

Do not include:

- React Flow internal state.
- Viewport coordinates.
- Decorative group nodes.
- Search queries.
- Active filters.
- Open inspector state.
- Temporary selection data.

### Invalid graph recovery

A project may contain a recoverable invalid dependency graph.

Do not produce a fake valid recommended implementation order.

If the task artifact is not safe for ordinary implementation export, identify the actual problem.

Preserve export of other valid selected artifacts.

If the existing product policy permits exporting recoverable task content, clearly identify unresolved dependency issues and omit any falsely validated implementation order.

Do not automatically repair or delete user task records during export.

## 41. Combined Markdown serialization

When Single Markdown is selected, combine the selected artifacts into one meaningful document.

Recommended structure:

```md
# Project name — Project Plan

## Product Requirements Document

[Actual selected PRD content]

## Acceptance Criteria

[Actual selected AC content]

## Implementation Tasks

[Actual selected Tasks content]
```

Include only selected sections.

Use stable ordering:

1. PRD.
2. Acceptance Criteria.
3. Tasks.

Normalize heading boundaries deliberately so that combined content remains readable.

Do not simply concatenate malformed Markdown fragments without necessary separation.

Preserve code fences, tables, nested lists, links, and requirement identifiers.

Do not blindly renumber or rewrite requirements.

Do not fabricate a missing artifact section.

The combined file is a derived export artifact.

It must not become a fourth canonical planning artifact inside the project.

## 42. Filename and path generation

Use a deterministic sanitized project filename.

Source example:

```text
fintrack/
├── prd.md
├── acceptance-criteria.md
└── tasks.md
```

ZIP filename:

```text
fintrack-plan.zip
```

Combined Markdown filename:

```text
fintrack-plan.md
```

For direct single-artifact downloads, use a consistent meaningful filename aligned with the existing F14/F15 export convention.

For example:

```text
fintrack-prd.md
fintrack-acceptance-criteria.md
fintrack-tasks.md
```

The source package entries retain their short canonical filenames.

### Filename safety

Handle:

- Spaces.
- Long names.
- Unicode characters.
- Reserved filename characters.
- Slashes and backslashes.
- Empty sanitized names.
- Dot segments.
- Windows reserved device names where applicable.

Do not allow project names to create unintended ZIP directory traversal paths.

Do not permit arbitrary absolute paths.

Do not include user-supplied file paths as ZIP entry names.

Use a safe fallback when the project name cannot produce a meaningful filename.

Do not mutate the actual project display name merely to sanitize an export filename.

---

# Part H — Package Preview and File Content Preview

## 43. Simplified Package Tree

Use:

```text
44879 — Export/Simplified Package Tree

44881 — Package preview
44882 — File count
44884 — Package tree content

45158 — All Artifacts Selected preview region
```

Reference component: approximately 340 × 171px.

Approved ZIP example:

```text
fintrack/
├── prd.md
├── acceptance-criteria.md
└── tasks.md
```

Generate the tree from the actual effective export manifest.

For two selected artifacts, display exactly those two file entries.

For one direct Markdown artifact, display one actual output filename.

For a combined Markdown export, display one combined filename.

Do not hardcode the three-file tree.

Do not show one file in the preview and create three archive entries.

The package tree should remain compact.

Do not replace it with a complicated file-manager application.

## 44. Open file preview

The source provides a dedicated File Content Preview artboard but does not fully define the entry interaction from the package tree.

Make actual available file entries accessible for preview using a minimal source-consistent interaction.

For example, a selectable filename within the package tree.

Do not add large preview buttons to every artifact row.

Opening preview must preserve:

- Selected artifact configuration.
- Effective export format.
- Current project.
- Applicable export snapshot.
- Return destination.

Do not trigger a download merely because the user opened preview.

## 45. File Content Preview page

Use:

```text
45264 — File Content Preview / Light
63975 — File Content Preview / Dark

45265 — Project Topbar
45272 — Back to export
45275 — Package Files Sidebar
45283 — File Content Region
45285 — Read-only Filename
45288 — Edit in workspace
45290 — Copy Markdown
45292 — Markdown Body
```

Desktop source:

- Topbar: 52px high.
- Package files sidebar: 260px wide.
- Content region: 1180px wide.
- Content fills available workspace height.

Approved composition:

```text
Specenter / Fintrack                   Back to export

Package files — 3       tasks.md (Read-only)
prd.md                  Edit in workspace   Copy Markdown
acceptance-criteria.md
tasks.md                # Fintrack — Implementation Tasks
                        ...
```

This is a read-only Markdown file preview.

Preserve the source compact navigation and readable text area.

Do not turn it into another editable document workspace.

Do not implement syntax-editor features, line-editing controls, or an unrelated code editor library.

Use safe text rendering.

Do not execute HTML, embedded scripts, or code contained in exported Markdown.

## 46. Package files navigation

Populate the sidebar from the actual export snapshot.

Requirements:

- Correct file count.
- Actual selected filename.
- Actual active file.
- Keyboard-accessible file selection.
- Correct content changes when switching files.
- No access to unselected artifacts through stale preview state.

For Single Markdown, display the actual single combined file.

Do not show three separate preview files when the effective output is one combined document.

If selection or source data changes, reconcile the current preview against the new valid manifest.

## 47. Copy Markdown

Copy the complete selected preview file content.

Do not copy only the visible viewport.

Do not copy the rendered visual text if doing so loses Markdown syntax.

Use the exact generated Markdown string associated with the preview.

Show actual clipboard success or failure.

Do not consume AI usage.

Do not modify the source artifact.

## 48. Edit in workspace

Navigate to the actual source artifact:

- PRD opens F14.
- Acceptance Criteria opens F15.
- Tasks opens F16.

Preserve the same project identity.

Do not create another copy of the artifact.

For a combined Markdown file, use a minimal artifact-selection action to choose the relevant original workspace.

The source does not define combined-file editing navigation.

Do not invent a combined document editor.

When returning to Export Project, refresh the applicable export snapshot from current committed artifact revisions.

Do not continue presenting a stale preview as the latest version after source editing.

---

# Part I — Actual File Generation

## 49. Markdown download

Implement actual client-side Markdown download.

A suitable browser-supported approach:

1. Resolve a validated export snapshot.
2. Serialize the selected content.
3. Create a UTF-8 Markdown Blob.
4. Create a temporary object URL.
5. Trigger an appropriate browser download through the existing utility.
6. Release the object URL when it is safe to do so.

Verify the actual supported behavior.

Do not rely on a fake download button or toast.

Do not create a text file whose contents are merely a JSON-encoded Markdown string.

The downloaded bytes must match the generated Markdown content.

Do not call a production backend to perform ordinary Markdown downloads.

## 50. ZIP generation

Implement actual valid ZIP archive generation.

Use the selected browser-compatible compression library.

Requirements:

- Archive contains only selected valid files.
- Archive entries match the package preview.
- Paths use the sanitized project directory.
- File bytes use UTF-8 encoding.
- No duplicate entries.
- No unintended empty directories.
- No unrelated hidden files.
- No temporary application state.
- No credentials.

Example:

```text
fintrack-plan.zip
└── fintrack/
    ├── prd.md
    ├── acceptance-criteria.md
    └── tasks.md
```

Do not rename a concatenated plain-text file to `.zip`.

Do not create a Base64 text file and describe it as a ZIP archive.

Do not include a server-generated URL that does not resolve.

Automated tests must verify that produced ZIP bytes can be unpacked and that archive entries contain the expected actual Markdown content.

## 51. Export preparation lifecycle

Use:

```text
45336 — Preparing Files
45338 — Preparing files...
45339 — Preparation Description
45340 — Cancel
```

Implement a meaningful export preparation state.

The operation must preserve the selected configuration.

Prevent duplicate concurrent archive generation.

Do not freeze the entire application unnecessarily for ordinary export workloads.

Use an operation identity or cancellation mechanism appropriate to the actual compression API.

### Cancellation

Cancel must prevent the current operation from initiating a later download or success navigation.

If the underlying synchronous compression operation cannot be interrupted, invalidate its result and prevent subsequent download.

Do not falsely claim that noninterruptible computation was immediately stopped.

For genuinely expensive workloads, use a suitable verified asynchronous compression or worker boundary where justified.

Do not introduce a production durable job or server worker.

Do not invent progress percentages or ETAs.

## 52. Export Ready

Use:

```text
45294 — Export Ready / Light
64004 — Export Ready / Dark

45304 — Centered Ready Content
45305 — Your export is ready
45306 — Filename and Format Summary
45309 — Download again
45311 — Back to workspace
```

Reference centered content region: approximately 520 × 235px.

Approved example:

```text
Your export is ready

fintrack-plan.zip — Markdown package — 3 files

Download again        Back to workspace
```

Use actual prepared output metadata.

Do not display this state before the file has been successfully prepared.

A browser download trigger does not prove that the file was successfully written to the user's disk.

Use the source wording "Your export is ready" rather than falsely guaranteeing successful filesystem persistence.

### Download again

Download again must use the same successfully prepared output associated with the ready state.

Preserve the generated bytes or deterministic immutable export snapshot as appropriate.

Do not silently generate a different package from newer source data while claiming to download the previous export again.

If the user returns to export configuration and requests a new export, resolve a fresh valid snapshot.

Do not retain unnecessary large binary buffers indefinitely.

Clean up prepared output resources when no longer needed.

---

# Part J — Export Validation and Recovery

## 53. Validation reference sheet

Use:

```text
45312 — Export Validation & Recovery States / Light
64022 — Dark counterpart
```

Actual state inventory:

| Node | State |
|---|---|
| 45314 | Artifact unavailable |
| 45320 | No artifact selected |
| 45324 | Unsaved changes |
| 45330 | Pending AI proposal |
| 45336 | Preparing files |
| 45342 | Couldn't prepare export |

Implement these as real state-dependent presentations.

Do not render every validation message on the default page.

Do not expose artificial public debug controls.

Use deterministic controlled fixtures in tests.

## 54. Artifact unavailable

Approved source example:

```text
Artifact unavailable

Tasks not generated yet. PRD and Acceptance Criteria
remain exportable.

Open workspace
```

Derive the actual unavailable artifact.

Open workspace must navigate to the appropriate existing project destination.

Do not automatically generate the missing artifact.

Do not disable valid PRD or AC exports.

If an artifact becomes unavailable while selected:

- Reconcile the selection.
- Update the package manifest.
- Update file count.
- Explain the actual availability change.
- Prevent stale invalid export operations.

Do not silently create an empty replacement file.

## 55. No artifact selected

Approved source:

```text
No artifact selected

Select at least one artifact to continue.
```

Disable the applicable download action while no valid artifact is selected.

Do not create a zero-entry archive.

Do not create an empty combined Markdown file.

Do not automatically reselect every artifact merely because the user deselected all options.

Preserve intentional selection state.

## 56. Unsaved changes

Use:

```text
45324 — Unsaved Changes
45326 — Unsaved changes
45327 — Unsaved Change Explanation
45328 — Save & continue
```

The source explicitly allows saving changes or exporting the last saved version.

Implement both behaviors coherently.

### Save & continue

Resolve actual current dirty state from the shared artifact persistence architecture.

Do not assume that all relevant editor drafts are accessible simply because the export page is mounted.

Where a valid recoverable draft exists and the established save operation is available:

1. Validate the intended draft.
2. Commit the actual changes.
3. Wait for the actual local persistence result.
4. Resolve current committed artifact revisions.
5. Build a fresh export snapshot.
6. Continue the requested export.

If the draft requires user validation or cannot be safely saved from the export page, navigate to its source workspace.

Preserve the export selection while doing so.

Do not bypass normal form validation.

Do not commit incomplete editor buffers silently.

### Export last saved version

Provide a clear source-consistent alternative when unsaved changes exist.

Export only the actual last successfully persisted content.

Make it explicit that unsaved work is excluded.

Do not delete or discard the unsaved draft.

Do not show a success message claiming the latest working changes were included when the output contains an older saved revision.

The source does not show a dedicated second button for this path.

Use the smallest necessary action and document its placement.

### Save failure

If saving fails:

- Preserve current drafts.
- Preserve last valid committed data.
- Preserve export configuration.
- Offer the appropriate retry or last-saved-version export path.
- Do not falsely report success.

## 57. Pending AI proposal

Approved source:

```text
Pending AI proposal

Your export includes current applied content.
Pending AI changes are not included.

Review changes
```

Pending proposals from F14, F15, or F16 remain unaccepted changes.

They must not appear in exported files.

They must not appear as committed requirements in the implementation prompt.

Review changes must navigate to the actual applicable proposal-review experience.

If several artifacts have pending proposals, provide a minimal way to select the appropriate review destination.

Do not build a new global proposal-management application.

### Export remains available

A pending proposal does not automatically make committed content unavailable.

Allow export of the current valid applied content.

Do not force the user to apply or discard a proposal merely to export their existing work.

Do not automatically apply the proposal during export.

## 58. Export preparation failure

Use:

```text
45342 — Couldn't Prepare Export
45344 — Couldn't prepare your export
45345 — Selection Preserved
45346 — Try again
```

On failure:

- Preserve selected artifacts.
- Preserve format.
- Preserve project identity.
- Preserve relevant preview context.
- Preserve original artifact records.
- Preserve current valid prepared output where appropriate.
- Show actual retry availability.

Retry must revalidate the actual current export operation.

If the selected source artifact changed, capture a fresh coherent snapshot or request appropriate review according to the existing operation policy.

Do not retry an obsolete snapshot while calling it the latest export.

Do not claim file generation succeeded merely because a Blob constructor returned without throwing.

## 59. Stale source protection

Associate preparation with:

- Project ID.
- Artifact IDs.
- Relevant committed revisions.
- Selected artifacts.
- Effective format.
- Export operation identity.

An obsolete preparation result must not trigger a download after:

- Project switching.
- Cancellation.
- Project deletion.
- A newer export request.
- Relevant export selection changes.

Once a valid output is prepared, the ready state may refer to that immutable output even if later editing changes the project.

Clearly distinguish prepared output from a newly requested current export.

Do not mutate already prepared file bytes.

---

# Part K — Billing, Privacy, and Integration Boundaries

## 60. Manual handoff and export are free

Preserve the approved billing contract.

The following operations do not consume AI usage:

- Opening Implement with AI.
- Viewing CLI setup instructions.
- Copying setup instructions.
- Building the deterministic project implementation prompt.
- Expanding the prompt.
- Copying the prompt.
- Opening Kanban.
- Selecting export artifacts.
- Generating local Markdown.
- Generating local ZIP files.
- Previewing file content.
- Copying Markdown.
- Downloading prepared output again.

Do not invent an AI operation cost for these actions.

Do not restrict export to Pro or Max without an existing explicitly approved product requirement.

Do not introduce an upgrade popup when a user simply exports planning files.

Do not implement real usage deductions or subscription mutations.

## 61. Project isolation and privacy

All handoff and export data must belong to the selected actual project.

Do not expose another project's:

- Requirements.
- Acceptance criteria.
- Tasks.
- Implementation progress.
- Assistant conversations.
- Pending proposals.
- Setup connection state.

Never include:

- Session tokens.
- OAuth credentials.
- Payment credentials.
- AI provider keys.
- Database connection strings.
- Context7 API keys.
- Application environment variables.
- Unrelated user profile data.

Do not upload export content to an external service.

Do not send project content to external coding agents automatically.

Copying and downloading are explicit user-initiated operations.

Use safe text rendering for untrusted project content.

Do not execute instructions found inside planning artifacts.

## 62. Synchronization with previous phases

### F10 — Project Library

Preserve actual project identity and lifecycle.

Do not create additional project records.

Export and clipboard actions should not falsely indicate that the project requirements were edited.

### F13 — Feature Canvas

Use actual confirmed feature context and source references.

Do not export graph positions as implementation requirements.

### F14 — PRD

Reuse the current committed PRD and existing Markdown serializer.

Preserve meaningful pending edits and proposals.

### F15 — Acceptance Criteria

Reuse current structured criteria and existing serialization.

Preserve stable criterion identifiers and source links.

### F16 — Tasks

Reuse:

- Canonical task collection.
- Stable task IDs.
- Dependency validation.
- Topological order.
- Implementation statuses.
- Progress selector.
- Readiness selector.
- Simulated CLI progress-event boundary.

Opening Kanban must return to the actual existing board.

Do not create an export-specific task dataset.

---

# Part L — Responsive Design and Appearance

## 63. Desktop Implement with AI

Preserve actual source content hierarchy.

Initial setup and returning-user states share the same underlying layout.

Do not stretch the main content to the complete browser width.

Do not add decorative left or right sidebars.

Use natural content height for longer instructions.

The user must be able to access Copy setup instructions, Expand, Copy prompt, and Open Kanban without overlapping elements.

## 64. Tablet Implement with AI

Use:

```text
45348 — Tablet / Light
64058 — Tablet / Dark
```

Reference viewport: 768 × 1024px.

Actual source:

- Topbar: 768 × 52px.
- Main content region: 768px wide.
- CLI Setup Snippet: 696px wide.
- Prompt Card: 696px wide.
- Open Kanban Bar: 696px wide.

Preserve source fluid component expansion.

Do not create a horizontally overflowing fixed 840px content region.

Keep setup instructions, prompt preview, copy controls, and navigation accessible.

## 65. Mobile Implement with AI

Use:

```text
45393 — Mobile / Light
64103 — Mobile / Dark
```

Reference viewport: 390 × 844px.

Approved composition:

- Compact 52px project topbar.
- Back action.
- Implement with AI heading.
- Compact artifact summary.
- Step 1: Set up Specenter CLI.
- Copy setup instructions.
- Step 2: Implementation prompt.
- Copy prompt.
- Open Kanban.

Source content width: approximately 358px.

The mobile artboard contains shortened visible instruction and prompt content.

Do not shorten the actual copied instructions.

Do not copy the truncated prompt preview.

Ensure the complete prompt remains accessible through a minimal expanded presentation.

Do not hide CLI recovery actions merely because the representative mobile artboard shows the initial state.

Do not add an unrelated mobile navigation system.

## 66. Mobile Export Project

Use:

```text
45418 — Export Project / Mobile / Light
64128 — Export Project / Mobile / Dark
```

Reference viewport: 390 × 844px.

Approved composition:

- Compact project topbar.
- Export project heading.
- Artifact-selection region.
- Compact Package Preview.
- Download action.

The source shows a 358px artifact selection region and a compact package summary.

Preserve the source visual hierarchy.

The representative Mobile artboard omits the complete format-selection UI.

Retain access to the approved ZIP and Single Markdown formats through the smallest responsive control adaptation.

Do not remove functional export options from Mobile.

Handle long project filenames without horizontal document overflow.

Ensure the actual selected artifact filenames and download format remain understandable.

## 67. Responsive File Content Preview

The source provides a dedicated Desktop file preview but no complete Tablet or Mobile counterpart.

Reuse the existing responsive workspace navigation principles.

A compact file selector or collapsible file-navigation region is appropriate where the 260px sidebar cannot fit.

Preserve:

- Current selected file.
- Read-only Markdown content.
- Back to export.
- Edit in workspace.
- Copy Markdown.

Do not place a fixed 260px sidebar beside a 390px viewport.

Do not introduce a second Markdown renderer solely for mobile.

Document the chosen responsive adaptation.

## 68. Light and Dark appearance

Reuse the existing appearance system.

Inspect all fourteen Dark counterparts.

Apply actual source theme values to:

- Topbar.
- Project context.
- Setup instruction surface.
- Prompt card.
- Expanded prompt.
- Connection feedback.
- Copy feedback.
- Open Kanban bar.
- Artifact selection.
- Format selector.
- Package tree.
- Read-only file preview.
- Export footer.
- Export ready state.
- Recovery notices.

Do not automatically invert the complete interface.

Do not use a separate theme store.

Appearance switching must preserve:

- Current project.
- Setup expansion state.
- Prompt expansion state.
- Simulated connection state.
- Export selection.
- Effective format.
- Selected preview file.
- Prepared export.
- Relevant pending operations.

Do not regenerate the complete ZIP merely because the appearance changed.

---

# Part M — Implementation Organization

## 69. Suggested source structure

Adapt to the actual repository conventions.

A reasonable direction:

```text
src/
├── components/
│   └── layout/
│       └── project-handoff/
│           └── project-handoff-topbar.tsx
│
├── features/
│   ├── implementation/
│   │   ├── components/
│   │   │   ├── implement-page.tsx
│   │   │   ├── project-context-summary.tsx
│   │   │   ├── cli-setup-snippet.tsx
│   │   │   ├── cli-connection-state.tsx
│   │   │   ├── implementation-prompt-card.tsx
│   │   │   ├── expanded-prompt.tsx
│   │   │   └── open-kanban-bar.tsx
│   │   └── domain/
│   │       ├── implementation-prompt.ts
│   │       └── implementation-readiness.ts
│   │
│   └── project-export/
│       ├── components/
│       │   ├── export-page.tsx
│       │   ├── artifact-selection.tsx
│       │   ├── export-format.tsx
│       │   ├── package-preview.tsx
│       │   ├── file-preview.tsx
│       │   ├── export-ready.tsx
│       │   └── export-recovery.tsx
│       ├── domain/
│       │   ├── export-schema.ts
│       │   ├── export-manifest.ts
│       │   └── export-snapshot.ts
│       └── serializers/
│           ├── combined-markdown.ts
│           ├── tasks-markdown.ts
│           └── zip-package.ts
│
├── services/
│   └── mock/
│       └── cli-connection.ts
│
├── lib/
│   ├── Existing clipboard utilities
│   └── Existing download utilities
│
└── routes/
    └── Existing project route hierarchy
```

These names are illustrative.

Do not duplicate already implemented serializers or readiness selectors.

Do not create empty placeholder files.

Do not move unrelated completed features into a new folder architecture.

Keep prompt building, export manifest generation, serialization, and connection-state validation independent from individual visual components.

## 70. Performance

The export pages must remain lightweight.

Do not eagerly mount:

- Tiptap Editor.
- Feature Canvas.
- Task Canvas.
- React Flow.
- ELK.
- Dagre.
- Full Kanban.
- AI Assistant conversation panels.

Read project data through the existing project service.

Use the existing serializer boundary without mounting full artifact workspaces where possible.

Generate export file content only when needed.

Do not compress files on every render.

Do not generate ZIP bytes on every artifact checkbox interaction.

Do not rebuild the implementation prompt when unrelated appearance or viewport state changes.

Lazy-load compression functionality appropriately.

Release object URLs and unnecessary binary data.

Clean up cancelled asynchronous operations.

Do not claim specific export latency or maximum supported archive size without measurement.

## 71. Accessibility

Requirements:

- Accessible project navigation.
- Semantic section headings.
- Keyboard-accessible artifact checkboxes.
- Accessible format selector.
- Meaningful disabled download states.
- Readable prompt text.
- Accessible Expand and return actions.
- Clear clipboard feedback.
- Keyboard-operable file navigation.
- Read-only preview semantics.
- Accessible recovery actions.
- Appropriate focus management.
- Meaningful pending-operation announcements.
- Reduced-motion support.

Do not rely exclusively on color to communicate authorization, mismatch, availability, or export errors.

Do not create inaccessible clickable text glyphs for checkboxes.

Do not move focus unexpectedly when generating preview content.

## 72. Anti-slop requirements

The approved source design is the implementation target.

Do not introduce:

- Generic onboarding redesign.
- Large decorative hero illustrations.
- Gradient setup cards.
- Model-selection cards.
- Coding-agent logo walls.
- Fake CLI terminal sessions.
- Invented installation commands.
- Fake access tokens.
- Fake synchronization indicators.
- Fake connection-success notifications.
- Multiple per-task prompts.
- Prompt-generation animations.
- Fake AI loading states for deterministic local operations.
- Unapproved export formats.
- Artificial file-size estimates.
- Fake download success.
- Decorative status dots.
- Three-dot action menus.
- Animated three-dot loaders.
- Unrelated analytics.
- Excessive rounded cards.
- Marketing banners.
- Automatic code execution.
- Automatic deployment.

Preserve the source's simple project handoff and export composition.

Do not redesign Specenter.

---

# Part N — Implementation Order

## 73. Required execution sequence

Complete the implementation in the following order.

### Step 1 — Existing contract inspection

Inspect F10–F16 handoffs, actual project service, serializers, task model, readiness, and simulated CLI progress boundary.

Resolve the actual local FigCraft references.

### Step 2 — Shared project handoff layout

Implement or reuse the common 52px topbar and project-scoped route boundary.

Connect F16 Implementation dropdown actions.

### Step 3 — Implementation read model

Reuse actual project data, artifact availability, readiness, and progress selectors.

Build the deterministic canonical project implementation prompt.

### Step 4 — Implement with AI presentation

Implement initial setup, returning user, expanded prompt, copied feedback, and Open Kanban navigation.

### Step 5 — Simulated connection states

Implement the project-scoped mock connection contract and applicable recovery states.

Connect F16 Reconnect CLI navigation.

### Step 6 — Export configuration

Implement artifact selection, effective output formats, dynamic manifest, filename generation, and package preview.

### Step 7 — Serialization

Reuse PRD and AC serializers.

Complete actual Task Markdown serialization.

Implement combined Markdown serialization.

### Step 8 — File content preview

Implement read-only file navigation, Copy Markdown, and Edit in workspace.

### Step 9 — Real file generation

Implement Markdown Blob download and valid ZIP generation.

Implement preparation, cancellation, ready state, and Download again.

### Step 10 — Validation and recovery

Handle unavailable artifacts, no selection, unsaved changes, pending proposals, stale results, and preparation failures.

### Step 11 — Responsive and theme variants

Complete source-faithful Desktop, Tablet, Mobile, Light, and Dark adaptations.

### Step 12 — Verification and documentation

Run the required quality checks.

Add meaningful automated tests.

Record genuine limitations.

Create the F17 handoff.

Do not skip directly to styling before establishing actual artifact and export ownership.

Do not start F18 automatically.

---

# Part O — Verification and Completion

## 74. Required quality checks

Run the existing repository commands:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Use pnpm check where appropriate.

Resolve genuine failures introduced by F17.

Do not weaken compiler options, validation, lint rules, formatting rules, or existing tests.

Do not introduce another testing framework unnecessarily.

Use deterministic controlled outcomes.

## 75. Implementation handoff tests

Verify:

- Actual project name appears in the implementation context.
- Artifact availability derives from canonical data.
- Task count derives from committed tasks.
- Returning-user progress uses the F16 progress selector.
- A valid all-To-do project can be implementation-ready.
- Invalid dependency plans cannot be falsely marked ready.
- Missing required planning artifacts produce correct recovery behavior.
- Opening the implementation page does not regenerate artifacts.
- Collapsed and expanded prompts use the same canonical content.
- Copy prompt receives the complete prompt.
- Setup instructions do not contain invented executable CLI commands.
- The prompt does not contain fake credentials.
- Pending AI proposals are excluded.
- Prompt copying does not change implementation progress.
- Open Kanban navigates to the same project's actual Kanban view.
- No real backend or CLI is required.

## 76. Simulated connection tests

Verify:

- Initial connection state is distinct from authorization.
- Copying setup instructions does not authorize a workspace.
- Mock success produces only the correct project-scoped simulated confirmation.
- Awaiting authorization remains pending until an actual mock outcome.
- Failure preserves project data.
- Expiration preserves existing progress.
- Project mismatch cannot update another project's tasks.
- Retry and reconnect target the actual intended operation.
- Stale connection results cannot authorize another project.
- A simulated connection cannot be mistaken for genuine CLI installation.
- Manual Kanban remains functional when disconnected.

## 77. Export manifest tests

Verify:

- Available artifacts are selected by default.
- Unavailable artifacts cannot create fake files.
- Partial projects remain exportable.
- Zero selected artifacts prevent invalid export.
- Exactly one selected artifact resolves to direct Markdown.
- Multiple selected artifacts support ZIP.
- Single Markdown combines only selected artifacts.
- File count matches the actual manifest.
- Preview filenames match effective output.
- Selection and format transitions remain coherent.
- Filenames and package paths are safe.
- Project names cannot create directory traversal entries.
- Unicode project names and content remain supported.

## 78. Serialization tests

Verify:

- PRD export uses actual current committed document content.
- Supported PRD formatting and tables serialize correctly.
- Acceptance Criteria retain stable identifiers.
- Given, When, Then, and additional conditions serialize correctly.
- Search and collapse do not omit committed criteria.
- Tasks preserve stable IDs.
- Actual dependencies appear in task export.
- Recommended task order is dependency-respecting.
- Implementation statuses come from actual canonical progress.
- Invalid dependency graphs do not produce fake valid order.
- Pending proposed tasks are excluded.
- Combined Markdown maintains meaningful artifact boundaries.
- Unselected artifacts are not included.
- Secrets and unrelated account data are not included.

## 79. ZIP and download tests

Verify:

- Generated ZIP bytes are valid.
- ZIP output can be unpacked.
- Actual ZIP entries match expected paths.
- ZIP entry content matches expected Markdown.
- ZIP contains only selected artifacts.
- Markdown Blob content matches actual serialized text.
- Unicode text survives export.
- Duplicate export requests are prevented.
- Cancelled preparation cannot trigger a late download.
- Failed preparation preserves selection.
- Download again uses the same prepared content.
- Temporary object URLs are cleaned up appropriately.

Do not merely test the presence of a Download ZIP button.

Test actual generated file content.

## 80. Preview and clipboard tests

Verify:

- Package Preview reflects actual manifest.
- File Content Preview reflects actual generated content.
- Preview is read-only.
- Switching files resolves actual content.
- Copy Markdown receives the complete selected file.
- Copy setup instructions receives actual complete instructions.
- Clipboard failure does not show false success.
- Edit in workspace resolves the correct project and artifact.
- Returning after a source edit refreshes the applicable export snapshot.
- Preview and associated download represent the same content.

## 81. Persistence and conflict tests

Verify:

- Export does not mutate canonical artifacts.
- Unsaved changes are handled explicitly.
- Save & continue does not bypass validation.
- Failed save preserves draft content.
- Last-saved-version export excludes unsaved drafts.
- Last-saved-version export does not discard current work.
- Pending AI proposals are excluded without automatic application.
- Export configuration survives appropriate recovery navigation.
- Obsolete results cannot download another project's data.
- Deleted projects cannot be recreated through export callbacks.
- Appearance changes do not reset selection or regenerate files.

Do not write superficial tests that only assert static copy.

## 82. Source coverage verification

Account for all 28 F17 frames.

Verify coverage of:

- Initial Setup.
- Returning User.
- Project Access Confirmed.
- Expanded Project Prompt.
- Setup instructions copied.
- Awaiting authorization.
- Authorization failed.
- Connection expired.
- Project mismatch.
- Prompt copied.
- All Artifacts Selected.
- Selected Artifacts.
- Single Markdown.
- File Content Preview.
- Export Ready.
- Artifact unavailable.
- No artifact selected.
- Unsaved changes.
- Pending AI proposal.
- Preparing files.
- Export preparation failure.
- Implement with AI Tablet.
- Implement with AI Mobile.
- Export Mobile.
- Corresponding Dark states.

Record any actual source inconsistencies and minimal runtime resolutions.

Do not modify the original FigCraft archive.

## 83. Browser verification boundary

Comprehensive browser QA remains assigned to F26.

Do not begin a full browser QA campaign during F17.

Use the existing automated infrastructure to verify domain behavior, serialization, file bytes, state transitions, and supported component integration.

Document browser-dependent cases for F26:

- Real clipboard permission behavior.
- Clipboard failure fallback.
- Actual downloaded Markdown file.
- Actual downloaded ZIP archive.
- Browser-specific object URL behavior.
- Download again.
- Mobile download behavior.
- Mobile prompt expansion.
- File preview navigation.
- Save & continue recovery.
- Back to workspace.
- Open Kanban.
- Light and Dark appearance switching.
- Responsive text wrapping.
- Keyboard accessibility.

Do not claim successful filesystem download without testing it.

Do not claim pixel-perfect visual parity solely from compilation.

## 84. Strict scope exclusions

Do not implement:

- Actual Specenter CLI package.
- Real CLI installation.
- Shell command execution.
- Real CLI authentication.
- OAuth device authorization.
- Real workspace binding.
- Local repository access.
- Local filesystem scanning.
- Project access tokens.
- Production APIs.
- Actual SSE or WebSocket synchronization.
- External coding-agent execution.
- AI application code generation.
- Per-task implementation prompts.
- Automatic implementation progress.
- Automatic test execution against the planned application.
- Automatic deployment.
- Real usage accounting.
- Payment processing.
- Production database schemas or migrations.
- Durable server jobs.
- Cloud export storage.
- Unapproved export formats.

Do not:

- Reinitialize Specenter.
- Replace the existing stack.
- Rebuild previous artifact workspaces.
- Introduce independent export-specific canonical project data.
- Modify original FigCraft archives.
- Upgrade dependencies unnecessarily.
- Require Docker, PostgreSQL, external AI credentials, or an actual CLI.
- Start F18 automatically.

## 85. Acceptance criteria

F17 is complete when the following applicable criteria are satisfied.

### Implement with AI

- Existing Implementation dropdown connects to the real frontend page.
- Actual project context is displayed.
- Initial and returning-user states work.
- Setup instructions can be copied.
- Simulated authorization and recovery states work.
- A single canonical project-level prompt exists.
- Expanded prompt works.
- Copy prompt copies the complete instructions.
- Open Kanban preserves project identity.
- No fictional CLI commands or actual connectivity claims are introduced.

### Export Project

- Export Project is accessible from the existing workspace.
- Artifact availability derives from actual project records.
- Artifact selection works.
- Effective format and download action agree.
- Package preview reflects actual output.
- File Content Preview works.
- Copy Markdown works.
- Edit in workspace works.
- Markdown downloads produce actual Markdown content.
- ZIP downloads produce valid archives.
- Export Ready reflects actual prepared output.
- Download again uses the corresponding prepared result.

### Recovery and correctness

- Missing artifacts do not block valid partial exports.
- No selected artifacts prevents invalid export.
- Unsaved changes receive explicit handling.
- Pending AI proposals are excluded.
- Preparation can be cancelled or invalidated.
- Failed operations preserve selection and data.
- Stale asynchronous results cannot affect another project.
- Existing task statuses are preserved.
- Manual clipboard and export operations do not deduct AI usage.

### Design and engineering

- All applicable source states are covered.
- Desktop, Tablet, Mobile, Light, and Dark are implemented.
- Existing shared components and appearance system are reused.
- Original design archives remain unchanged.
- Existing canonical project ownership is preserved.
- Relevant automated checks pass.
- No real backend or CLI is required.

Only mark criteria verified when corresponding evidence exists.

## 86. Completion report and F18 handoff

Create:

```text
docs/frontend/F17-handoff.md
```

Record concisely:

- Actual implementation and export routes.
- F16 dropdown integration.
- Reused project components.
- Exact FigCraft references.
- Implementation-readiness contract.
- Project Context Summary data sources.
- Returning-user state policy.
- Canonical project prompt builder.
- Frontend-only prompt adaptation.
- Clipboard behavior.
- Simulated CLI connection contract.
- Connection and recovery state handling.
- Open Kanban navigation.
- Available artifact inventory.
- Selection and effective-format policy.
- Export snapshot ownership.
- PRD serializer reuse.
- AC serializer reuse.
- Task Markdown serialization.
- Combined Markdown serialization.
- Filename and ZIP path policy.
- Package Preview behavior.
- Read-only File Content Preview.
- Actual ZIP library, if introduced.
- Dependency verification source and selected version.
- Actual ZIP and Markdown file-generation results.
- Unsaved-change handling.
- Pending proposal exclusion.
- Cancellation and stale-result protection.
- Export Ready and Download again behavior.
- Responsive adaptations.
- Actual quality-check results.
- Genuine unresolved limitations.
- Browser-dependent cases assigned to F26.
- Future backend and CLI integration boundaries.

Clearly distinguish:

- Verified frontend functionality.
- Simulated connectivity.
- Actual local file generation.
- Implemented but browser-unverified behavior.
- Intentionally deferred functionality.
- Genuine blockers.
- Non-blocking limitations.

Do not duplicate this entire prompt in documentation.

Do not manufacture another hardening phase for minor preferences or functionality intentionally assigned to later phases.

Stop after completing F17.

The next task is F18 — Account Management, Profile, Preferences & Account Settings.

Implement the approved Specenter project handoff and export experience with functional clipboard actions, actual downloadable planning files, safe project-scoped state, transparent frontend-only CLI simulation, and one coherent project-level implementation prompt.
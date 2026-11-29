# F14 — Main Workspace, PRD Editor, Tiptap Integration, AI Assistant, Diff Review & Version History

## 1. Objective

Implement Specenter's complete Main Workspace foundation and Product Requirements Document editing experience based on the latest approved FigCraft designs.

Continue directly from the initial PRD generation handoff established during F13.

This task covers:

- Shared Main Workspace application shell.
- Project navigation and artifact tabs.
- Left navigation rail.
- Fully functional Tiptap document editor.
- Formatting toolbar.
- Block insertion and block management.
- Slash commands.
- Selected-text formatting toolbar.
- Document tables.
- Dynamic table of contents.
- Focused editing layout.
- AI assistant panel.
- Contextual AI-assisted editing.
- Mock AI conversations and generation.
- Proposed document changes.
- Unified and side-by-side diff review.
- Apply, discard, retry, and outdated proposal states.
- Document autosave and recovery.
- Version History.
- Historical read-only preview.
- Version comparison and restoration.
- Project context panel.
- Upstream requirement-change detection.
- Downstream artifact review indicators.
- Individual PRD Markdown export.
- Acceptance Criteria generation transition.
- Handoff to F15.
- Desktop, Tablet, Mobile, Light, and Dark appearances.

The result must be an operational frontend document workspace.

Do not substitute static document mockups, a textarea pretending to be a rich-text editor, hardcoded AI conversations, or fake formatting buttons for actual functionality.

All AI operations remain deterministic frontend simulations.

Do not implement real AI APIs, production authentication, database persistence, usage accounting, or durable background jobs.

The actual Acceptance Criteria workspace belongs to F15.

## 2. Inspect the existing repository

Before modifying the application, inspect the current working directory and completed implementation handoffs.

Required references:

```text
design/figcraft/user.figcraft

docs/frontend/figcraft-manifest.json
docs/frontend/design-system.md
docs/frontend/F02-handoff.md
docs/frontend/F05-handoff.md
docs/frontend/F09-handoff.md
docs/frontend/F10-handoff.md
docs/frontend/F11-handoff.md
docs/frontend/F12-handoff.md
docs/frontend/F13-handoff.md

docs/architecture/architecture.md
docs/architecture/dependency-baseline.md
docs/architecture/implementation-boundaries.md

docs/spec/DESIGN.md

src/routes/
src/components/
src/features/
src/services/
src/stores/
src/schemas/
src/lib/
src/styles/
src/assets/

package.json
pnpm-lock.yaml
```

Use actual repository locations where they differ from these suggested paths.

Identify:

- Existing authenticated prototype route boundary.
- Canonical project service.
- Stable project identity and lifecycle.
- Confirmed discovery context and revisions.
- Confirmed technology-stack context and revisions.
- Canonical Feature Canvas hierarchy.
- Initial PRD generation result from F13.
- Existing document seed format.
- Current project planning-stage representation.
- Existing persistence and query invalidation mechanisms.
- Existing mock asynchronous operation conventions.
- Conditional insufficient AI usage result.
- Existing Account Dropdown.
- Existing appearance mechanism.
- Installed Tiptap packages and extensions.

Do not recreate F10–F13 functionality.

Do not introduce a second canonical project collection.

Preserve unrelated working-directory changes and original FigCraft archives.

If an essential prerequisite is missing, implement only the minimum compatible extension needed by F14 and document the dependency.

## 3. Authoritative FigCraft references

The primary source is:

```text
design/figcraft/user.figcraft

05 · PRD Editor
Page ID: 37616
```

The current archive contains 20 Light and 20 Dark top-level frames.

### Workspace variants

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| PRD Workspace / Default | 37617 | 59388 | 1440 × 900 |
| AI Assistant Closed | 37741 | 59512 | 1440 × 900 |
| TOC Closed | 37845 | 59616 | 1440 × 900 |
| Focused Editing | 37942 | 59713 | 1440 × 900 |
| Active Conversation | 38019 | 59790 | 1440 × 900 |

### Editing, AI and history

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| Document Editing | 38149 | 59920 | 1440 × 368 |
| AI Assistant States | 38211 | 59981 | 1960 × 321 |
| Unified Diff Review | 38257 | 60027 | 1440 × 900 |
| Side-by-side Comparison | 38358 | 60128 | 1440 × 900 |
| Historical Preview | 38455 | 60225 | 1440 × 900 |
| Version Comparison | 38536 | 60306 | 1440 × 900 |
| Restore Confirmation & Error | 38607 | 60377 | 420 × 163 |
| Project Context & Artifact Navigation | 38616 | 60385 | 1720 × 423 |

### Responsive and recovery

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| Tablet | 38682 | 60451 | 768 × 1024 |
| Mobile | 38758 | 60527 | 390 × 844 |
| Mobile AI Assistant | 38783 | 60552 | 390 × 844 |
| Mobile Diff Preview | 38801 | 60570 | 390 × 844 |
| Recovery States | 38815 | 60584 | 1100 × 531 |
| Generating Acceptance Criteria | 38857 | 60626 | 1440 × 900 |
| AC Generation Failed | 38902 | 60671 | 1440 × 900 |

### Reusable components

```text
37459 — 14 · Main Workspace & PRD Components (P12)

37462 — Main Workspace Global Topbar
37486 — Artifact Tabs / Needs Review
37494 — Save Indicator

37501 — Left Navigation Rail
37520 — Document Formatting Toolbar

37579 — AI Assistant / Proposed Changes
37585 — AI Assistant / Composer
37590 — Unified Diff Block
37598 — Acceptance Criteria Generation Artwork
```

Resolve every reference against the actual local archive.

If a newer owner-approved design revision exists, use its equivalent frames and document the changed references.

Read actual visible characters, vector artwork, component overrides, layout dimensions, and theme-specific values.

Do not implement reference sheets as independent application routes.

Artboard heights are reference measurements, not fixed CSS application heights.

## 4. Technology constraints

Continue using the existing installed stack:

- TanStack Start and TanStack Router.
- React and TypeScript.
- Tailwind CSS v4.
- Base UI.
- Lucide React.
- TanStack Query.
- Zod.
- Zustand only where appropriate.
- Existing Geist Variable and Geist Mono Variable fonts.
- Existing appearance and semantic token system.
- Tiptap.
- Existing Vitest, Oxlint, and Oxfmt tooling.

Use the installed Tiptap packages established during F01, including the compatible React, StarterKit, Markdown, and Table packages.

Inspect the actual installed extension inventory.

Do not assume every required extension is already enabled merely because its package exists.

### Documentation verification

Consult Context7 for installed-version APIs relevant to:

- Tiptap React integration.
- SSR-compatible editor initialization.
- StarterKit extension composition.
- Document JSON.
- Markdown parsing and serialization.
- Table extension configuration.
- Link and underline support.
- Editor selection and transactions.
- Bubble or contextual menus.
- Custom extension commands.
- ProseMirror transaction mapping.
- Undo/redo history.
- Editor performance and destruction.
- TanStack Query persistence and mutation integration.

Verify the APIs against actual installed package definitions.

If Context7 is unavailable, use official documentation and local package inspection.

Do not copy examples written for incompatible Tiptap versions.

Do not register duplicate extensions with conflicting names.

Use only the existing approved open-source Tiptap architecture.

Do not require:

- Tiptap Cloud.
- Tiptap paid AI services.
- Tiptap Pro credentials.
- Hosted collaboration.
- Yjs.
- WebSocket collaboration servers.
- A separate document-storage backend.

If a genuinely necessary formatting capability is not provided by the installed dependencies, use the smallest compatible official open-source extension or a focused local implementation.

Document any necessary dependency addition.

Do not install another rich-text editor or complete UI framework.

---

# Part A — Shared Main Workspace

## 5. Main Workspace architecture

F14 establishes the shared Main Workspace used by later PRD, Acceptance Criteria, and Tasks experiences.

Conceptual ownership:

```text
Authenticated User Boundary
│
├── Project Library
├── Idea & Discovery
├── Tech Stack Selection
├── Feature Canvas
│
└── Main Workspace
    ├── Global project topbar
    ├── Artifact navigation
    ├── Left navigation rail
    ├── Active secondary panel
    └── Active artifact workspace
        ├── PRD — F14
        ├── Acceptance Criteria — F15
        └── Tasks — F16
```

Do not force the Dashboard sidebar into this workspace.

Do not render the public navbar or footer.

Do not reuse the pre-workspace stepper as the primary navigation after entering the Main Workspace.

Do not render React Flow merely because the current project originated from Feature Canvas.

### Routes

Reuse the established project-route contract from F10–F13.

If the artifact route structure has not been finalized, an illustrative direction is:

```text
/projects/$projectId/prd
/projects/$projectId/ac
/projects/$projectId/tasks
```

These are suggested paths, not FigCraft-defined URLs.

Use the actual existing route conventions.

Keep stable project identity across artifact navigation.

Do not create a new project when switching tabs.

Do not create separate routes for every formatting menu, selected-text state, proposal, or diff-view mode.

Do not implement the complete AC and Tasks pages before their assigned phases.

## 6. Global topbar

Primary source:

```text
37462 — Shared Global Topbar
37618 — PRD Workspace Global Topbar
```

Reference height: 50px.

Preserve three functional regions:

### Left

- Specenter brand.
- Current project name.
- Project dropdown indicator.

### Center

- PRD.
- Acceptance Criteria.
- Tasks.

### Right

- Current save status.
- Export.
- Generate AC.

Use the actual current project name.

Do not hardcode Fintrack.

Do not add unrelated breadcrumbs, notification icons, model selectors, or subscription badges.

### Project dropdown

The source establishes the project-name dropdown trigger but does not provide a complete dedicated dropdown interaction reference.

Inspect any existing approved implementation first.

If none exists, use the smallest coherent project-navigation treatment.

It may provide access to the current project context and existing project destinations.

Do not invent project sharing, team switching, ownership transfer, or other project-management features.

Record the implemented menu inventory as an implementation decision.

## 7. Artifact navigation

Implement the actual three-tab artifact navigation.

The selected artifact must derive from the current route.

Do not maintain a disconnected manually selected tab that becomes inconsistent with browser navigation.

Support the source-derived states:

- Current artifact.
- Available artifact.
- Not-yet-generated artifact.
- Existing artifact that needs review.

The PRD tab opens the current document.

The Acceptance Criteria tab must respect whether the project already has valid AC data.

The Tasks tab must respect whether the project already has valid task data.

Do not create fake AC or task records simply because their tabs are visible.

Where a future artifact route is not implemented, use the smallest appropriate route boundary or recovery behavior compatible with previous handoffs.

Do not falsely present an ungenerated artifact as completed.

### Generation versus navigation

Generate AC initiates the mock generation workflow.

Selecting an artifact tab is navigation, not implicit permission to regenerate existing data.

Do not automatically rerun AI generation when switching tabs.

## 8. Left navigation rail

Use:

```text
37501 — Shared Left Navigation Rail

37503 — AI Chat
37506 — Project Context
37509 — Version History
37513 — Back to Projects
37516 — Account
```

Reference width: 50px.

Preserve the actual separation between:

- Primary workspace panel controls at the top.
- Back to Projects and Account controls at the bottom.

Implement:

- AI Assistant toggle.
- Project Context toggle.
- Version History toggle.
- Back to Projects navigation.
- Existing Account Dropdown.

Do not add a second Dashboard sidebar.

Do not add unrelated document-management navigation.

The AI Assistant, Project Context, and Version History occupy the appropriate secondary workspace panel.

Use one coherent panel-selection mechanism.

Do not render all three panels simultaneously.

Opening Version History must use the historical-preview layout rather than stacking another sidebar over the existing AI Assistant.

The Account control must reuse the established account and Appearance functionality.

Do not create another user profile or theme store.

## 9. Workspace layout and panel visibility

Primary references:

```text
37617 — Default
37741 — AI Assistant Closed
37845 — TOC Closed
37942 — Focused Editing
```

Desktop source geometry:

| Region | Width |
|---|---:|
| Left navigation rail | 50px |
| AI Assistant panel | 300px |
| Document Editor Area | 876px |
| Table of Contents | 214px |
| Document reading column | 640px |

When AI Assistant closes:

- Left rail: 50px.
- Editor: 1176px.
- TOC: 214px.

When TOC closes:

- Left rail: 50px.
- AI Assistant: 300px.
- Editor: 1090px.

When both close:

- Left rail: 50px.
- Editor: 1390px.

Use these source relationships to build a fluid layout.

Do not hardcode four separate Desktop page implementations.

### Reading width

The central editor may expand as panels close.

The actual document reading column must retain its source-supported comfortable maximum width.

Do not stretch body paragraphs across the complete 1390px editor region.

Keep the reading column centered within available space.

### Scroll ownership

Use appropriate independent scroll regions for:

- AI conversation history.
- Main document.
- Version History where required.
- Project Context where required.
- Table of Contents if its content exceeds available height.

Do not create unnecessary nested document scrolling.

The editor must remain scrollable without moving the complete application chrome.

The AI composer must remain reachable beneath its conversation history.

The formatting toolbar should retain its intended relationship with the document scrolling area.

### State preservation

Closing or reopening panels must not:

- Recreate the document.
- Reset document selection.
- Discard edits.
- Regenerate assistant responses.
- Clear conversation history.
- Reset the project.
- Trigger an unnecessary save.
- Reset the reading position without reason.

---

# Part B — Document Model & Tiptap Editor

## 10. Consume the F13 PRD handoff

The PRD Editor must initialize from the actual project-owned generation result created during F13.

Validate:

- Stable project ID.
- Initial document seed.
- Document content shape.
- Discovery input revision.
- Technology-stack input revision.
- Feature hierarchy revision.
- Generation status.
- Available feature traceability.

Do not regenerate a document merely because the editor route opens.

Do not initialize the same seed repeatedly.

If a valid current PRD already exists, restore it.

Do not overwrite manually edited content with the original generated PRD.

If the initial seed is Markdown, convert it through the approved Tiptap Markdown integration.

If the initial seed is structured JSON, validate it against the actual configured editor schema.

Handle conversion or validation failures through a recoverable document-loading state.

Do not silently replace invalid data with a blank editor and then persist that blank document over the original.

## 11. Canonical document representation

Maintain a clear distinction between:

- Current editable document.
- Last successfully persisted document.
- Initial generated document.
- Immutable historical versions.
- Pending AI proposal.
- Export representation.

Use schema-valid Tiptap/ProseMirror JSON as the canonical editable rich-text representation where compatible with the established F13 handoff.

Markdown should be a derived import/export format.

Do not maintain two independently writable canonical documents in both Markdown and JSON.

An illustrative direction:

```ts
type ProjectPrd = {
  id: string
  projectId: string
  documentRevision: string
  content: JSONContent
  sourceDiscoveryRevision: string
  sourceStackRevision: string
  sourceFeatureRevision: string
  updatedAt: string
}
```

Adapt the implementation to actual repository conventions.

This is a frontend contract, not a final database schema.

Use validated serializable data.

Do not store React components, live editor instances, DOM references, or ProseMirror transactions inside persisted project records.

### Live editor ownership

Tiptap owns the active document editing state.

The project service owns durable prototype persistence.

TanStack Query owns the appropriate persisted read models and cache.

Do not mirror the complete editor state into several independently writable Zustand stores.

Use narrowly scoped UI state for panel visibility, proposal review, and other interactions.

Avoid full document serialization on every selection-only update.

## 12. Document section identities and traceability

F15 must be able to link Acceptance Criteria to actual PRD requirements.

Establish stable document section or requirement identifiers.

Do not rely exclusively on:

- Visible heading text.
- Array index.
- Heading number.
- DOM position.
- Raw character offsets.

A heading may be renamed, reordered, or moved.

Its stable identity must remain usable where the logical requirement remains the same.

Use an appropriate supported Tiptap extension or focused custom node attributes to represent stable block and section identifiers.

Maintain meaningful mappings between:

- PRD sections.
- Source feature IDs from F13.
- Current requirement content.
- Source document revision.

The model must support unknown or manually created requirements that do not yet have a Feature Canvas reference.

Do not fabricate feature mappings merely to make every paragraph appear traced.

Do not remove or silently repurpose an existing feature ID when its PRD heading changes.

If a requirement is deleted, preserve enough revision information for future AC review rather than pretending its source still exists.

### Identity behavior

Ensure:

- Ordinary text editing preserves the block identity.
- Moving a block preserves its identity.
- Duplicating or pasting a block does not create conflicting IDs.
- Newly inserted headings receive stable identities.
- Version restoration preserves the identities from the restored snapshot.
- AI proposal application preserves identities for logically retained sections.

Document the exact identifier strategy.

## 13. Source PRD structure

The Fintrack source defines the following document outline:

```text
Fintrack
Product Requirements Document

1. Product overview
2. Target users
3. Product goals
4. Functional requirements
   4.1. Account management
   4.2. Transaction management
   4.3. Budget management
   4.4. Financial reports
5. Business rules
6. Non-functional requirements
7. Technical stack
8. Scope boundaries
```

Use the actual source document content for the relevant Fintrack fixture where available.

The default artboard shows only the upper part of the document.

The TOC includes sections below the visible viewport.

Do not omit those sections simply because their body content is not visible within the reference.

Use the actual F13 generation result to provide the complete document.

Where the source does not provide complete body text for a section, derive a coherent mock document section from the confirmed project inputs and identify it as prototype-generated content.

Do not present invented body content as exact source copy.

### Context accuracy

The Fintrack example must not become a permanent document template containing financial requirements for every project.

The actual document must reflect:

- Current project idea.
- Confirmed discovery answers.
- Confirmed technologies.
- Current feature hierarchy.
- Explicitly unresolved requirements.

Do not turn unanswered discovery decisions into confirmed product requirements.

For example, an undecided access model must not automatically become a confirmed private-only access policy.

Preserve source wording only where it remains consistent with the actual fixture context.

## 14. Editor initialization

Implement the actual editor using Tiptap and the verified installed React integration.

Requirements:

- SSR-compatible initialization.
- Stable editor instance lifecycle.
- Valid extension composition.
- Correct initial content loading.
- Correct editable/read-only transitions.
- Proper cleanup on route change.
- No duplicate editor instances.
- No unintended document replacement on ordinary renders.

Use the documented SSR handling for the installed Tiptap version.

Do not render incompatible browser-only editor code during server initialization.

Do not call `setContent` on every React render or every project query update.

External document updates must enter through an explicit synchronization boundary.

Avoid moving the cursor, resetting selection, or clearing native editor history during autosave.

## 15. Document typography and reading surface

Use:

```text
37677 — Document Editor Area
37678 — Formatting Toolbar
37697 — PRD Reading Column
```

Default reading-column reference width: 640px.

Preserve actual:

- Document title hierarchy.
- Document subtitle.
- Section heading typography.
- Subheading typography.
- Paragraph spacing.
- List indentation.
- Table styling.
- Reading-column padding.
- Source theme differences.

Do not replace the source document appearance with:

- A generic blog template.
- A giant document card with excessive shadows.
- A Word-style multi-page paper canvas.
- A Notion clone with unrelated controls.
- Markdown syntax displayed as ordinary document text.

The actual editor must render semantic rich-text content.

Keep the document easy to read in both themes.

Do not arbitrarily give Dark mode a white paper surface unless the actual source requires it.

## 16. Formatting toolbar

Use:

```text
37520 — Document Formatting Toolbar
37678 — Default Workspace Toolbar
```

Reference height: 40px.

Approved visible controls:

```text
Paragraph ▾
B
I
U
S
List
1. List
Link
Table
Additional formatting action
```

Implement real commands for:

- Paragraph.
- Heading 1.
- Heading 2.
- Heading 3.
- Bold.
- Italic.
- Underline.
- Strikethrough.
- Bullet list.
- Ordered list.
- Link.
- Table.

Use verified Tiptap commands.

Do not create formatting buttons that only change visual active state without modifying document content.

### Selection-aware behavior

The toolbar must reflect the actual current editor selection.

For example:

- Bold is active when the applicable selected content is bold.
- Heading dropdown reflects the current text block type.
- List controls reflect actual list state.
- Unsupported commands are appropriately disabled.

Toolbar interactions must preserve the intended editor selection.

Opening a formatting dropdown must not accidentally move the editing target to another paragraph.

Do not force the editor to lose focus after every command.

### ZERO DOTS resolution

The source contains a three-dot formatting overflow trigger.

The later global ZERO DOTS requirement prohibits ellipsis menus.

Replace this with the smallest explicit More or Formatting action treatment consistent with the existing design system.

Preserve the source compact toolbar.

Do not add a second full toolbar row merely to resolve this conflict.

## 17. Formatting dropdown

Use the actual Document Editing reference:

```text
38149 — Document Editing
38163 — Formatting Dropdown
```

Approved options:

1. Paragraph.
2. Heading 1.
3. Heading 2.
4. Heading 3.
5. Bullet list.
6. Numbered list.

Implement actual block-format conversion.

Do not convert selected text into literal strings such as `# Heading`.

Preserve the editor's structural semantics.

Changing heading level must update the document outline correctly.

Do not create a second document title automatically when changing a normal content heading.

## 18. Block hover controls

Use:

```text
38152 — Block Hover Controls & Selection Toolbar
38154 — Block Hover Control
```

The source displays:

- Add block control.
- Drag handle.
- Adjacent document heading.

Implement source-consistent block hover controls.

They must appear in the intended document margin without shifting the entire reading column.

### Add block

Open the existing supported block-insertion mechanism at the appropriate location.

Do not insert an unrelated block at the document end.

### Drag handle

Enable actual block reordering where supported by the verified open-source Tiptap architecture.

Do not use a paid extension that requires a license or cloud service.

If the installed open-source extensions do not provide the exact required handle behavior, implement a focused ProseMirror-compatible block movement mechanism.

Preserve:

- Block content.
- Stable block identity.
- Marks.
- Nested list or table semantics.
- Document validity.

Do not reorder blocks solely by modifying DOM positions.

The document transaction must reflect the actual move.

Provide an accessible non-drag alternative if necessary.

Do not invent unrelated block types or nested page management.

## 19. Slash menu

Use:

```text
38176 — Slash Menu
38177 — / Insert block
```

Approved inventory:

- Text.
- Heading 1.
- Heading 2.
- Heading 3.
- Bulleted list.
- Numbered list.
- Table.
- Divider.

Implement an actual contextual slash command menu.

Requirements:

- Opens at an appropriate typed slash-command location.
- Filters supported commands.
- Supports keyboard navigation.
- Supports selection by keyboard or pointer.
- Closes with Escape.
- Preserves normal editing behavior.
- Removes the consumed command trigger only when an insertion is committed.

Do not remove arbitrary slash characters from normal written content.

Do not intercept slashes inside URLs or other contexts where the trigger is inappropriate.

Do not add image generation, embedded websites, database views, task boards, or code execution commands.

Use only the supported source block types.

## 20. Selected-text toolbar

Use:

```text
38157 — Selection Toolbar
```

Approved controls:

```text
B    I    U    Link    Edit with AI
```

Display the toolbar for a meaningful document selection.

Use verified Tiptap selection and positioning APIs.

Requirements:

- Applies formatting to the actual selected range.
- Remains positioned relative to the selection.
- Does not clip outside the editor viewport.
- Does not accidentally select another block.
- Dismisses when the applicable selection is no longer active.
- Supports accessible interaction.

Do not display this toolbar permanently over the document.

Do not show it for selections made inside unrelated assistant or navigation UI.

### Edit with AI

This action must capture the actual selected text and its surrounding document context.

It does not immediately modify the document.

It opens or activates the AI Assistant's contextual editing flow described later.

## 21. Links

Implement actual link insertion and editing using the verified Tiptap extension behavior.

Use the smallest source-consistent input treatment where the design does not specify a dedicated link dialog.

Validate acceptable URL schemes.

Do not permit executable JavaScript URLs or unsafe arbitrary HTML insertion.

Opening a link while editing must follow a predictable interaction that does not prevent ordinary text selection and editing.

Preserve links during persistence, version restoration, and Markdown export.

Do not require an external link-preview service.

## 22. Tables

Use:

```text
38194 — Document Table Reference
```

Source table:

| Module | Core Requirement |
|---|---|
| Accounts | Sign in, profile management, account settings |
| Transactions | Add/edit transaction, categories, history |
| Budgets | Monthly budget, spending limits, summary |
| Reports | Financial overview, expense reports, CSV export |

Implement actual editable document tables.

Use the verified installed Tiptap Table extension configuration.

Support the minimum functional operations needed for a usable editor:

- Insert table.
- Edit cell content.
- Navigate cells.
- Add or remove rows.
- Add or remove columns.
- Delete table.

Where the source does not fully define table-management menus, use a compact contextual treatment consistent with the existing toolbar and document UI.

Do not introduce a spreadsheet editor or complex database-table subsystem.

Preserve source visual table styling.

Long cell content must wrap appropriately.

Large tables must remain accessible on narrow viewports through bounded overflow rather than causing the entire application to overflow horizontally.

Validate table persistence and Markdown serialization.

Do not silently lose rows or cells during export.

---

# Part C — Dynamic Document Outline

## 23. Table of Contents

Use:

```text
37712 — Table of Contents
```

Reference width: 214px.

Visible heading:

"On this page"

The source contains the full document outline, including subsections.

Implement the TOC from the actual current document structure.

Do not hardcode the Fintrack heading list.

The TOC must update when:

- A heading is created.
- A heading is renamed.
- Heading level changes.
- A section moves.
- A section is deleted.
- An AI proposal is applied.
- A previous document version is restored.

### Heading numbering

Preserve visible source numbering for the initial document.

Do not automatically renumber arbitrary user-entered headings unless a numbering feature has already been approved.

The outline must reflect actual rendered heading content.

Do not calculate an unrelated numbered outline that disagrees with the document.

### Navigation

Selecting a TOC item must:

1. Resolve its stable heading identity.
2. Locate the actual current document block.
3. Scroll the document region to that heading.
4. Update the active-section treatment.

Respect the formatting-toolbar offset.

Do not scroll the whole application unnecessarily.

Avoid invalid anchors after editing or deleting headings.

Do not insert browser-history entries for every passive scroll-position change.

## 24. Active section and outline visibility

Track the active section using the actual document scroll container.

Reuse relevant existing observer or scroll-tracking utilities where appropriate.

Do not blindly reuse a public-document TOC hook that assumes window scrolling.

The editor has its own scroll region.

Support:

- Normal reading.
- TOC selection.
- Editing headings.
- AI proposal application.
- Historical preview.
- Theme switching.
- Closing and reopening the outline.

Do not let active-section tracking move the user's cursor.

### Outline closed

Use:

```text
37845 — TOC Closed
37942 — Focused Editing
```

The source provides an Outline action when the TOC is closed.

Make it functional.

Opening the outline must restore the appropriate panel without rebuilding the document.

---

# Part D — AI Assistant

## 25. Assistant panel composition

Use:

```text
37657 — AI Assistant Panel
37658 — Panel Header
37661 — Conversation/Empty Content
37671 — Composer Region

37585 — Reusable AI Composer
```

Reference Desktop width: 300px.

Preserve:

- AI assistant heading.
- New-conversation action.
- Close action.
- Scrollable conversation content.
- Bottom composer.
- Source compact spacing.

Do not add:

- AI model dropdown.
- Temperature controls.
- Token counters.
- Internet search toggle.
- Agent execution mode.
- Coding terminal.
- Voice input.
- File attachments without an approved reference.

The assistant is scoped to the current PRD and its project context.

It is not a general-purpose chatbot product.

## 26. Empty assistant state

Use the Default workspace reference.

Approved content:

```text
How can I help with your PRD?

Review product requirements
Find missing requirements
Improve a section
Check scope consistency
```

Implement all four source-defined quick actions.

The exact prompt text for each action may be generated through concise deterministic instructions associated with that action.

### Suggested behavior

Review product requirements:

- Review the current document structure and requirements.

Find missing requirements:

- Identify potentially incomplete or unresolved requirements using available project context.

Improve a section:

- Use the active selected section or request a section selection.

Check scope consistency:

- Compare the current document with the confirmed project context and feature hierarchy.

Do not pretend the local mock performs genuine semantic reasoning.

These actions must be operational through the deterministic mock-assistant boundary.

Do not return an identical canned answer for every action.

Do not add generic marketing shortcuts or unrelated AI suggestions.

## 27. Composer

Approved placeholder:

"Ask anything about this PRD..."

Preserve the source multiline composer and send-action treatment.

Requirements:

- Accept meaningful multiline instructions.
- Prevent whitespace-only submission.
- Prevent duplicate send operations.
- Preserve the typed message until submission succeeds at the appropriate local boundary.
- Retain selected contextual references.
- Support keyboard accessibility.
- Preserve normal multiline editing.
- Handle IME composition correctly.

Use established composer keyboard conventions where applicable.

Do not invent mandatory token or character limits unsupported by the approved product requirements.

Closing the assistant must not discard the current typed instruction.

## 28. Conversation lifecycle

Implement project-scoped assistant conversation state.

Keep:

- Stable conversation identity.
- User messages.
- Assistant messages.
- Relevant selected context.
- Associated proposals.
- Pending operation state.

Do not create hardcoded chat bubbles that are disconnected from actual user input.

Use the current project identity to prevent conversations appearing under the wrong project.

### New conversation

The source header includes a plus action.

Implement a new-conversation operation.

Starting a new conversation must not delete the PRD, Version History, or project context.

If an unresolved proposal exists in the current conversation, preserve or explicitly resolve it according to the established policy.

Do not silently apply or discard document changes.

The source does not establish a separate conversation-history management page.

Do not build one during F14.

Use a minimal project-owned conversation persistence policy.

Record whether previous conversations remain stored and how the active conversation is selected.

## 29. Active conversation styling

Use:

```text
38019 — Active Conversation / Light
59790 — Active Conversation / Dark
```

Source example:

User instruction:

"Add support for recurring transactions to the PRD."

Assistant response:

"I've prepared changes to the transaction requirements and business rules to support recurring income and expenses."

Preserve the actual source conversation composition.

Do not substitute a generic oversized ChatGPT-style central conversation layout.

Inspect actual message alignment, widths, typography, backgrounds, sender labels, and spacing.

Keep user and assistant messages visually distinguishable.

Do not add decorative AI sparkle icons, fake model branding, or unnecessary avatar backgrounds.

The response must be associated with the actual submitted instruction.

## 30. Contextual selected-text editing

Use:

```text
38214 — Selected Text Context
38218 — Selected Section Context
38219 — Contextual Composer Placeholder
```

The source displays:

```text
4.2. Transaction management    ×

Describe the changes you want...
```

Capture the selected document context with:

- Project ID.
- Document ID.
- Current document revision.
- Stable section or block identity.
- Selected text.
- Applicable selection range.
- Relevant surrounding content.

Do not depend exclusively on raw character offsets that become stale after editing.

Display the actual selected section or meaningful text context.

The remove action must detach the context without deleting the selected text from the PRD.

Do not automatically attach the entire document as the visible selected-text chip.

## 31. Contextual editing actions

Use:

```text
38220 — Contextual AI Editing
```

Approved actions:

1. Improve clarity.
2. Make more concise.
3. Expand requirements.
4. Rewrite.
5. Custom instruction.

Implement each through the same assistant request contract.

### Context safety

These operations act on the selected document content.

They must not unexpectedly rewrite unrelated sections.

For contextual edits, the expected change scope should remain associated with the selected requirement or block.

If a proposed change affects additional sections, explicitly identify those sections in the proposal.

Do not silently broaden an Edit with AI request into a full-document regeneration.

Preserve selected context if the mock request fails.

## 32. Typed mock assistant provider

Implement a small asynchronous client-safe mock provider.

A suitable request contract contains:

```ts
type PrdAssistantRequest = {
  projectId: string
  documentId: string
  baseRevision: string
  instruction: string
  selectedContext?: SelectedPrdContext
}
```

The provider may return:

- Informational response without document changes.
- Valid proposed document changes.
- Controlled failure.
- Cancelled operation.
- Conditional insufficient AI usage.

Adapt the actual types to existing architecture.

### Deterministic behavior

For the Fintrack recurring-transaction example, reproduce the source-backed proposal.

For other supported requests, use bounded deterministic transformations or context-aware prototype fixtures.

Do not invent arbitrary requirements and label them as actual AI analysis.

If the mock cannot produce a meaningful supported edit, return an honest limited mock response instead of a fabricated successful proposal.

Do not call real LLM endpoints.

Do not send document content to external services.

Do not build production AI prompt orchestration.

## 33. Generating and Stop behavior

Use:

```text
38233 — AI Response Generating
38235 — Reviewing the transaction requirements...
38237 — Generating...
38238 — Stop
```

Implement an actual pending operation state.

Preserve existing messages and the user's instruction.

Display source-consistent scoped generation feedback.

Do not replace the entire workspace with a loading overlay.

### Stop

Stop must abort or invalidate the active local mock operation.

A late response must not:

- Create a new proposal.
- Modify the document.
- Overwrite a newer conversation.
- Appear under another project.
- Mark a cancelled request successful.

Use an AbortSignal or established cancellation mechanism.

Do not merely hide the spinner while the original asynchronous operation continues to commit results.

Do not introduce random failure rates or visible debug controls.

---

# Part E — Proposal & Diff Architecture

## 34. Critical proposal boundary

AI Assistant output must not directly mutate the PRD.

The only permitted document-changing assistant flow is:

```text
User instruction
      ↓
Mock assistant response
      ↓
Validated proposed document changes
      ↓
User reviews actual diff
      ↓
Apply changes or Discard
```

Do not automatically call editor replacement commands when a mock assistant response finishes.

The current document remains unchanged until a valid Apply changes operation succeeds.

Do not autosave the proposed document as though it were already accepted.

Do not store a proposal as the current historical version before application.

## 35. Proposal model

A suitable frontend model may include:

```ts
type PrdProposal = {
  id: string
  projectId: string
  documentId: string
  baseRevision: string
  instruction: string
  proposedContent: JSONContent
  affectedSectionIds: string[]
  status:
    | 'ready'
    | 'outdated'
    | 'applying'
    | 'applied'
    | 'discarded'
    | 'apply-failed'
}
```

Adapt to the actual existing schema.

A validated structured patch is also acceptable if it is more appropriate than storing a complete proposed document snapshot.

The proposal must remain tied to the exact document state from which it was generated.

Do not use an unrelated textual replacement operation that can modify the wrong repeated paragraph.

Maintain a recoverable immutable base snapshot or equivalent reference sufficient to review the actual differences.

Do not store executable model-generated JavaScript, HTML scripts, or arbitrary editor commands.

Validate proposed content against the supported document schema before it becomes eligible for application.

## 36. Proposed changes card

Use:

```text
37579 — Reusable Proposed Changes Card
38073 — Active Conversation Proposal
```

Approved source composition:

```text
Proposed changes

2 sections modified

- Transaction management
- Business rules

Review changes →
```

Derive:

- Actual number of affected sections.
- Actual section titles.
- Proposal status.
- Availability of the Review changes action.

Do not hardcode two changed sections.

Do not mark a proposal applied merely because the user opened its review.

If an informational assistant response does not propose edits, do not invent an empty proposal card.

## 37. Unified Diff Review

Use:

```text
38257 — Unified Diff Review / Light
60027 — Unified Diff Review / Dark

38323 — Diff Review Area
38324 — Review Header
38332 — Diff Content Region
38353 — Review Action Footer
```

The source keeps:

- Main Workspace topbar.
- Left navigation rail.
- AI Assistant panel.

The normal document editor and TOC area are replaced by the review surface.

Reference review-area width: 1090px.

Approved header:

```text
Review proposed changes
2 sections modified

Side-by-side
Close ×
```

Content:

- Changed sections navigation.
- Actual section-specific differences.
- Removed content.
- Added content.

Footer:

- Discard.
- Apply changes.

Do not implement this as a tiny confirmation dialog.

Do not render the entire proposal as a raw JSON diff or Git patch.

The review must be readable as a product requirements document.

## 38. Source recurring-transaction diff

The supplied source illustrates:

### Section 4.2. Transaction management

Removed:

"Users can manually record income and expenses."

Added:

"Users can record one-time and recurring income and expenses with configurable intervals."

### Section 5. Business rules

Added:

"Recurring transactions are generated automatically based on their configured schedule."

These are source-backed example differences.

However, the default Fintrack artboard's original transaction paragraph uses different wording.

Do not fake a removal by copying the example removed sentence when that sentence is not actually present in the current document.

Compute the difference from the actual proposal base and actual proposed content.

The source example establishes the visual treatment and expected type of change, not permission to fabricate a document diff.

## 39. Actual diff calculation

Implement a deterministic document comparison mechanism.

Use stable section and block identifiers where possible.

Support the relevant differences between supported document content:

- Added sections.
- Removed sections.
- Modified paragraphs.
- Changed lists.
- Changed headings.
- Relevant formatting changes.
- Relevant table changes.

Do not rely on line-by-line Markdown comparison alone if it loses meaningful rich-text structure.

Do not claim two documents are identical merely because their plain text matches when actual formatting or table structure differs.

Use a focused document-aware comparison strategy appropriate to the supported editor schema.

A small established diff utility may be used only if necessary and compatible with the current architecture.

Do not introduce a second editor engine solely for comparison.

### Review accuracy

The previewed proposed content must match the content that will actually be applied.

Do not show a simplified harmless diff and then apply additional unreviewed modifications.

If an operation changes a structure that cannot be represented through the current diff renderer, present a truthful affected-block comparison rather than hiding the change.

Do not allow invisible changes to be applied.

## 40. Side-by-side comparison

Use:

```text
38358 — Side-by-side Comparison / Light
60128 — Side-by-side Comparison / Dark
```

Approved column labels:

- Original document.
- Proposed document.

The view-switch action becomes:

"Unified view"

Implement switching between unified and side-by-side views of the same proposal.

Requirements:

- Preserve the active changed section.
- Preserve proposal identity.
- Show actual corresponding original and proposed content.
- Keep comparison read-only.
- Preserve Apply and Discard actions.

Do not calculate a second unrelated proposal when changing view mode.

Do not make either comparison column editable.

Do not add fake change percentages or similarity scores.

## 41. Diff appearance

Use the actual source diff treatment and shared semantic tokens.

The global Dark Mode design specifies:

| Difference | Dark text | Dark localized surface |
|---|---|---|
| Added | #87B69A | #1A2E22 |
| Removed | #E18B83 | #331D1C |

Use source-supported Light mode counterparts.

Preserve explicit addition and removal markers.

Do not rely on color alone.

Do not apply saturated green and red backgrounds to the entire workspace.

Highlight only the affected content.

Do not replace neutral unchanged document content with unnecessarily colored cards.

## 42. Apply changes

Apply must be a deliberate document transaction.

Before applying:

1. Resolve the actual current project and document.
2. Validate the proposal's content.
3. Verify the proposal is still applicable.
4. Verify the relevant base revision.
5. Resolve pending document saves.
6. Prevent concurrent conflicting apply operations.
7. Preserve the current document as recoverable history.

On success:

- Apply the reviewed document changes.
- Update the current document revision.
- Preserve stable identities for retained requirements.
- Create an AI-assisted revision record.
- Mark the proposal Applied.
- Update the document outline.
- Update relevant dashboard PRD previews.
- Update downstream review metadata.
- Return to the appropriate editing state.

Do not mark Applied before the actual operation succeeds.

Do not silently replace unrelated document sections.

Do not create a new PRD artifact ID merely because a revision was applied.

The application operation and its version metadata must remain coherent.

If persistence fails, do not leave the application claiming a successfully saved applied proposal while the persisted document still contains the previous version.

Use a recoverable transaction policy appropriate to the frontend mock service.

## 43. Discard proposal

Discard must:

- Leave the current document unchanged.
- Mark the proposal Discarded.
- Preserve the relevant conversation history.
- Close or update the review state.
- Prevent the discarded proposal from being accidentally applied.

Do not create a document revision for discarding a proposal.

Do not delete unrelated assistant messages.

Closing the review is not necessarily equivalent to discarding the proposal.

Preserve a pending proposal when the user merely closes its review, unless an established approved behavior defines otherwise.

## 44. Outdated proposals

Use:

```text
38248 — Outdated & Apply Error
38251 — Proposal outdated — document changed
38252 — Review updated document / Regenerate
```

Approved copy:

"Proposal outdated — document changed"

Provide the source-defined recovery actions:

- Review updated document.
- Regenerate.

### Critical revision checking

If the user manually edits the document after a proposal was created, the previous proposal may no longer be safely applicable.

Detect this using the actual current working document revision or equivalent content identity.

Do not check only the last saved revision.

An unsaved manual edit can also make a proposal outdated.

Do not blindly apply a stale proposal and overwrite intervening edits.

Do not silently rebase changes onto a different document without showing the user the resulting updated proposal.

### Recovery

Review updated document:

- Return to the current live document.
- Preserve the existing proposal record.
- Explain its outdated state through the approved treatment.

Regenerate:

- Use the original relevant instruction and latest document context.
- Create a new proposal associated with the latest valid document revision.
- Preserve the current document while generating.

If regeneration fails, retain the current document and original proposal history.

## 45. Apply failure

Use:

```text
38253 — Apply Error
```

Approved copy:

"Couldn't apply these changes. Please try again."

Action:

"Retry"

On failure:

- Preserve the current valid document.
- Preserve the actual pending proposal.
- Preserve the assistant conversation.
- Restore retry availability.
- Do not create a successful revision record.
- Do not mark downstream artifacts changed if the document change was not committed.

Retry must revalidate the proposal against the latest document state.

If the document has changed in the meantime, show the outdated-proposal state instead of retrying an invalid application.

Prevent duplicate application.

---

# Part F — Version History

## 46. Version History panel

Use:

```text
38455 — Historical Preview / Light
60225 — Historical Preview / Dark

38495 — Version History Panel
```

Reference panel width: 300px.

The source replaces the Assistant panel with Version History.

Preserve the actual list composition, date grouping, compact metadata, active selection, and close action.

Source example:

```text
Today

Current version
2:42 PM — Manual changes

Added recurring transactions
2:18 PM — AI-assisted revision

Updated product scope
1:50 PM — Manual changes

Initial PRD
1:24 PM — Generated PRD
```

These labels and timestamps are illustrative examples.

Display actual version data.

Do not hardcode Today's date or the source example times.

Do not generate fake version events to fill the list.

### ZERO DOTS

Some source version rows use decorative circle markers and middle-dot separators.

Apply the later global ZERO DOTS requirement using explicit labels, approved selection treatments, and dash separators.

Do not redesign the complete history panel.

## 47. Version data model

Implement immutable historical document snapshots.

A suitable shape:

```ts
type PrdVersion = {
  id: string
  documentId: string
  projectId: string
  revision: string
  content: JSONContent
  source:
    | 'generated'
    | 'manual'
    | 'ai-assisted'
    | 'restored'
  title: string
  createdAt: string
  restoredFromVersionId?: string
}
```

Adapt to the existing project-data contract.

Persist stable identities, actual document content, relevant source metadata, and valid timestamps.

Do not store references to the live mutable editor document.

Historical content must not change when the current document is edited.

### Initial version

Create the initial Generated PRD history entry from the actual F13 generation result.

Do not create another identical initial version on every editor visit.

## 48. Autosave versus Version History

Autosave and historical versions serve different purposes.

### Autosave

Protects the user's latest work.

### Version History

Provides meaningful recoverable document revisions.

Do not create a new visible historical version for every keystroke.

Do not add hundreds of versions during a single paragraph edit.

Use a documented checkpoint policy.

A suitable frontend policy:

- Initial generation creates an immutable version.
- Successful AI proposal application creates an immutable version.
- Restoration creates an immutable version.
- Manual editing creates coalesced meaningful checkpoints.
- Pending autosave preserves the current working document independently.

The precise checkpoint interval is not specified by the source.

Choose a modest deterministic policy compatible with the existing local persistence implementation.

Ensure navigation and explicit commit boundaries do not lose the final meaningful manual edit.

Do not silently delete historical snapshots through an undisclosed retention limit.

If browser-storage constraints require bounded history, document the actual limitation and avoid promising unlimited history.

## 49. Historical preview

Use:

```text
38513 — Historical Document Area
38514 — Historical Preview Toolbar
38521 — Historical Reading Column
```

Approved source banner:

```text
Viewing version from 2:18 PM (Read-only)

Compare with current
Restore this version
```

Display the actual historical timestamp.

The historical document must be read-only.

Do not allow formatting, slash commands, block movement, or ordinary typing to modify the selected historical version.

Do not accidentally modify the current live document while rendering historical content.

### Editor isolation

Use a separate read-only rendering context or another verified Tiptap-supported architecture that safely distinguishes historical snapshots from the live editor.

Do not replace the live editor content with a historical snapshot and accidentally autosave it.

Preserve the current document and its unsaved editing state when opening history.

Returning to Current version restores the live editing experience.

## 50. Compare with current

Use:

```text
38536 — Version Comparison / Light
60306 — Version Comparison / Dark
```

Approved header example:

"Comparing 2:18 PM with current version"

Use the actual selected version and current document.

Reuse appropriate document-diff components from proposal review.

Do not build two completely different comparison engines.

Distinguish historical comparison from AI proposal review.

Historical comparison must not display an Apply changes action that treats the old version as a new assistant proposal.

Its source action is:

"Restore this version"

Keep the comparison read-only.

## 51. Restore version confirmation

Use:

```text
38607 — Restore Confirmation & Error / Light
60377 — Dark counterpart
```

Approved dialog:

```text
Restore this version?

The current PRD will be replaced with this version.
Your current document will remain available in Version History.

Cancel
Restore version
```

Implement actual restoration.

### Critical preservation rule

Restoring an older version must not delete the current document or intervening historical versions.

Before replacing the current document, preserve its latest valid content in Version History if it is not already represented by an equivalent snapshot.

Then create a new current revision containing the restored historical content.

Preserve a reference to the restored source version where useful.

Do not rewrite the old version's timestamp or content.

### Restore transaction

On successful restoration:

- Preserve the complete existing history.
- Preserve the current pre-restore document.
- Apply the selected historical content as a new current revision.
- Update the editor and outline.
- Update dashboard document previews.
- Mark affected pending AI proposals outdated.
- Update downstream AC and task review metadata where appropriate.

Cancel must leave the current document and history unchanged.

Prevent duplicate restore requests.

### Restore failure

The source sheet does not provide a separate complete restore-failure interaction composition.

Use the existing neutral recovery primitives with concise truthful failure feedback.

Keep the selected historical version and current document recoverable.

Do not mark the restoration successful if persistence failed.

## 52. Native editor Undo versus Version History

These are separate capabilities.

Tiptap/ProseMirror editing history handles ordinary document editing operations.

Version History handles immutable document snapshots.

Do not replace native text Undo with a custom global project-history shortcut that conflicts with the editor.

Verify that AI application and restoration enter the appropriate editor transaction/history boundary.

Do not preserve a stale native undo stack that unexpectedly resurrects unrelated content from another project.

Document the editor-history behavior for:

- Manual formatting.
- Block movement.
- AI proposal application.
- Historical version restoration.
- Project switching.

Do not guarantee cross-reload native undo persistence unless actually implemented.

Version History remains the durable frontend recovery mechanism.

---

# Part G — Project Context & Artifact Synchronization

## 53. Project Context panel

Use:

```text
38616 — Project Context & Artifact Navigation

38619 — Project Context Panel
38620 — Project context
38621 — Project idea
38624 — Discovery answers
38627 — Tech stack
38647 — Feature hierarchy
38650 — Open Feature Canvas
```

Implement actual project context from F11–F13.

Approved sections:

- Project idea.
- Discovery answers.
- Tech stack.
- Feature hierarchy.

Use collapsible source-consistent sections.

Do not display hardcoded Fintrack values for unrelated projects.

### Context content

Project idea:

- Actual current confirmed project idea.

Discovery answers:

- Actual confirmed selections and explicitly unresolved answers.

Tech stack:

- Actual selected technologies, including valid custom selections.

Feature hierarchy:

- Current canonical project/module/feature/subfeature relationships.

Use the existing technology-brand assets where applicable.

Do not create another independently editable copy of the Feature Canvas hierarchy.

The panel is a contextual read model.

### Open Feature Canvas

Navigate to the actual existing F13 route for the same project.

Preserve the PRD's recoverable unsaved editing state.

Do not start feature regeneration automatically.

## 54. Detect changed project context

Use:

```text
38653 — Upstream Requirements Changed Notice
```

Approved copy:

```text
Project context has changed.

Review the affected requirements before continuing.

Review changes
Keep current document
```

The PRD was generated from particular discovery, stack, and feature hierarchy revisions.

If those upstream requirements change, the current PRD may become outdated.

Detect material changes through the established revision contracts.

Do not use a generic project updatedAt timestamp as the sole change signal.

The following must not automatically invalidate the PRD:

- Theme change.
- Canvas pan or zoom.
- Node position changes.
- Branch collapse.
- Opening a panel.
- Project-library sorting.

Meaningful feature requirements and technology selections may affect the PRD.

### Review changes

Expose the actual affected upstream context.

Use a minimal source-consistent review mechanism.

Where suitable, allow a new mock assistant proposal based on the changed context.

Do not immediately rewrite the PRD.

Preserve the existing document until the user approves any proposed document change.

### Keep current document

Keep the actual document unchanged.

Acknowledge the current upstream revision according to the implemented prototype review policy.

Do not pretend the document was automatically rewritten or validated against the new context.

Keep a distinction between:

- Original generation input.
- Latest acknowledged context.
- Current document revision.

The exact acknowledgment behavior is not fully specified by the source.

Document the implemented policy.

A later material upstream change must be able to trigger a new review notice.

## 55. Downstream artifact review

Use:

```text
38661 — Artifact Needs Review State
38670 — Downstream Notice
```

Approved visible treatment:

"Acceptance criteria need review — changes to the PRD may affect existing acceptance criteria."

When a meaningful PRD change affects an already-generated downstream artifact, update its review metadata.

Do not automatically regenerate or delete AC and Tasks.

The future F15 and F16 implementations will own their respective review and reconciliation experiences.

### Revision-aware behavior

Record enough source revision information for future artifacts to distinguish:

- Current source revision.
- Artifact generation revision.
- Relevant requirement identities.
- Potentially affected requirements.

A conservative prototype policy may mark an existing dependent artifact as needing review when its source requirements change.

Do not claim precise impact analysis where no supported mapping exists.

Purely presentational editing should not falsely invalidate downstream requirements.

For example, changing a paragraph's bold formatting is not automatically a material change to the requirement meaning.

If the implementation cannot reliably distinguish a material change, document the conservative behavior.

Do not show Needs review for an artifact that has never been generated.

Do not mark an artifact synchronized merely because the user opened its tab.

## 56. Dashboard integration

Reuse the canonical project service.

Ensure the F10 project-card preview reflects actual current PRD information.

Requirements:

- Project name remains consistent.
- PRD availability follows actual committed document state.
- Relevant overview excerpts derive from current document content.
- Modification metadata follows meaningful persisted edits.
- Deleted or archived projects follow existing lifecycle rules.
- Stale asynchronous operations cannot recreate deleted project data.

Do not create separate hardcoded preview documents.

Do not generate fake acceptance criteria or task graphs merely because the PRD exists.

---

# Part H — Autosave, Persistence & Recovery

## 57. Document persistence

Persist the current PRD through the existing canonical project service.

Maintain clear ownership of:

- Live editor content.
- Latest working revision.
- Last successfully persisted revision.
- Historical snapshots.
- Proposal metadata.
- Relevant conversation state.
- Source requirement mappings.

Use the existing validated browser-persistence convention.

Do not create another unrelated document database.

### Save scheduling

Use a modest debounced autosave strategy for normal document editing.

Do not persist the entire project for every selection or cursor-position update.

Do not reset the autosave timer merely because a toolbar menu opens.

Flush important pending saves at appropriate navigation or commit boundaries.

Prevent out-of-order saves from replacing newer saved content.

A completed save must be associated with the exact document revision it attempted to persist.

Do not set the latest document state to Saved merely because an earlier revision's save succeeded.

## 58. Save indicator

Use:

```text
37494 — Save Indicator
```

Approved labels:

```text
Saving...
Saved.
Couldn't save.
Offline.
```

Derive status from actual persistence and connectivity behavior.

Do not show all states simultaneously.

Saved refers to the successful prototype persistence of the relevant document state.

It does not imply production cloud synchronization.

Use compact source-defined typography.

Do not add decorative status dots.

The literal three periods in "Saving..." are ordinary text punctuation and are not a prohibited three-dot animated loader.

Do not animate them as a loading indicator.

## 59. Navigation with pending edits

The user may leave the PRD through:

- Back to Projects.
- Artifact tabs.
- Open Feature Canvas.
- Account navigation.
- Browser navigation.

Preserve pending document work using the existing persistence and unsaved-change conventions.

Do not add a confirmation modal for every ordinary route change if the document is already saved.

When meaningful unsaved edits would otherwise be lost, provide an appropriate minimal recovery or confirmation mechanism.

Do not trap the user in the editor indefinitely if storage is unavailable.

Do not silently discard the only recoverable copy of a document.

Handle browser reload and route unmount as safely as the actual local persistence model supports.

Do not claim guaranteed persistence during unexpected browser termination if the implementation cannot guarantee it.

## 60. Document loading

Use:

```text
38819 — Document Loading
```

The source specifies a continuous skeleton preserving:

- Application shell.
- Document heading blocks.
- Paragraph rhythm.

Do not display a generic dashboard skeleton.

Do not replace a previously available current document with a blank editor during background refetching.

Do not unnecessarily remount Tiptap every time the project query enters a fetching state.

## 61. Document loading failure

Use:

```text
38821 — Document Loading Failure
```

Approved copy:

```text
Couldn't load your PRD

We couldn't load this document. Your project data is safe.

Try again
Back to projects
```

Retry must attempt the actual relevant document retrieval.

Back to projects uses the existing Dashboard destination.

Do not generate a random replacement PRD.

Do not erase valid existing project data after a failed load.

Distinguish loading failure from a genuinely empty editable document.

## 62. Save failure

Use:

```text
38830 — Save Error
```

Approved copy:

```text
Couldn't save your changes. Try again.

Your recent edits remain in the editor.

Retry save
```

On failure:

- Keep the actual live editor content.
- Preserve the last successfully persisted snapshot.
- Preserve current selection and meaningful history where possible.
- Restore retry availability.
- Do not falsely report Saved.

Retry must save the appropriate latest intended content.

Do not discard newer edits merely to retry an older failed snapshot.

Prevent competing saves from corrupting persistence order.

## 63. Assistant failure

Use:

```text
38837 — AI Request Error
```

Approved copy:

```text
Couldn't complete your request.

Previous conversation and instructions are preserved.

Retry
```

Retry must use the correct request context.

If the document changed materially after the failed request, use the appropriate latest-context recovery policy.

Do not modify the PRD merely because the assistant request failed.

Do not remove the submitted instruction or existing conversation.

## 64. Offline state

Use:

```text
38844 — Offline State
```

Approved copy:

```text
You're offline. Your unsaved changes are still here.

Editing continues locally until connection returns.
```

Local manual editing must remain available where browser resources and storage support it.

Do not require Internet connectivity to type, format, or locally persist the document.

Pause or reject only relevant simulated remote-style AI operations.

Do not claim the frontend contains an actual production synchronization engine.

Clean up connectivity listeners and stale asynchronous callbacks appropriately.

## 65. Conditional insufficient AI usage

Use:

```text
38848 — Insufficient AI Usage
```

Approved visible heading:

"Not enough AI usage"

Actions:

- View plans.
- Back to document.

Reuse the existing F11–F13 limitation contract.

Respect the confirmed pricing model:

- Free, Pro, Max.
- Monthly usage consumed before purchased extra usage.
- Extra usage available only to eligible active Pro and Max subscribers.
- No automatic top-up.
- Manual editing and export do not consume AI usage.

Do not invent operation prices, allowance quantities, or actual usage deductions.

Do not introduce payment processing.

### Manual functionality remains available

Insufficient usage must not prevent:

- Manual document editing.
- Text formatting.
- Block insertion.
- Table editing.
- Outline navigation.
- Version History access.
- Version restoration.
- Markdown export.
- Ordinary project navigation.

Applying an already-prepared valid local proposal must not be charged a fabricated additional AI cost.

Do not implement intrusive per-operation credit confirmation dialogs.

Do not remove the user's current document when an AI request is unavailable.

---

# Part I — Individual PRD Export

## 66. Export dialog

Use:

```text
38671 — Export Dialog
```

Reference width: 320px.

Approved content:

```text
Export

Product Requirements Document

Markdown (.md)

Cancel
Export
```

Implement actual individual PRD Markdown export.

Do not leave the Export button as an inert placeholder.

### Export behavior

Export the actual current document.

Resolve pending inspector or formatting transactions before producing content.

Do not export the initial generated seed if the user has subsequently edited the PRD.

Use the verified Tiptap Markdown serialization support.

Preserve applicable:

- Headings.
- Paragraphs.
- Bold and italic.
- Lists.
- Links.
- Tables.
- Dividers.
- Other supported formatting.

Some rich-text marks may require a documented Markdown representation or safe compatible fallback.

Do not silently claim lossless serialization if the installed Markdown format cannot preserve a supported mark.

Use a meaningful sanitized filename derived from the current project name.

For example:

```text
fintrack-prd.md
```

Generate the file locally through an appropriate browser download mechanism.

Clean up temporary object URLs.

Do not require external storage, backend file generation, or paid AI usage.

The full project-level Implement with AI and multi-artifact export experience belongs to F17.

Do not implement ZIP export, CLI execution, or external coding-agent integration during F14.

---

# Part J — Acceptance Criteria Generation

## 67. Generate AC action

The source Global Topbar contains:

"Generate AC"

F14 owns the initial AC-generation transition.

F15 owns:

- Actual AC workspace.
- Structured Given/When/Then editing.
- Criterion management.
- Feature coverage.
- Structured AC diff review.
- AC version history.
- Requirement traceability interactions.

Before generation:

- Resolve the actual project and current PRD.
- Ensure meaningful requirement content exists.
- Resolve invalid document state.
- Resolve outstanding required upstream-context review according to the documented policy.
- Flush relevant pending saves.
- Capture the latest valid document revision.
- Include stable source requirement identities.
- Prevent duplicate generation operations.

Do not generate AC from a stale initial PRD seed when a newer document exists.

Do not generate criteria from an unaccepted AI proposal.

Do not include irrelevant formatting-toolbar state or assistant conversation messages as confirmed product requirements.

### Existing AC data

If the project already contains valid AC records, do not silently overwrite them with a new initial-generation result.

Preserve the established artifact lifecycle.

Any future regeneration or affected-criteria reconciliation belongs to the F15 review workflow.

## 68. Generating Acceptance Criteria screen

Use:

```text
38857 — Generating Acceptance Criteria / Light
60626 — Generating Acceptance Criteria / Dark

37598 — Reusable AC Generation Artwork
38877 — Actual Artwork Instance
```

Artwork reference size: 300 × 180px.

Approved copy:

```text
Generating acceptance criteria

Turning your requirements into testable scenarios.

Structuring testable scenarios

Cancel
```

The source artwork depicts a PRD requirement transforming into an acceptance criterion.

Example:

```text
Product Requirements Document
4.2. Transaction management

AC-01
Record an expense

GIVEN
user is signed in

WHEN
valid expense amount is submitted

THEN
transaction is saved to history
```

Reproduce actual source artwork using the existing extracted assets or lightweight SVG/CSS.

Do not use a real Tiptap instance solely to render this loading illustration.

Do not display invented progress percentages, processing logs, token usage, or completion estimates.

Keep the operation deterministic and cancellable.

## 69. Minimal F15 handoff

Inspect the next source page:

```text
06 · Acceptance Criteria
Page ID: 39056

39057 — Acceptance Criteria / Default / Light
39768 — Source Requirement Preview, Coverage Review & PRD Changed Notice
```

The F15 design establishes:

- Criteria grouped by modules and features.
- Given/When/Then scenarios.
- Stable criterion identifiers.
- Source PRD requirement references.
- Feature coverage review.

Prepare a minimal typed generation handoff that supports these concepts.

Illustrative structure:

```ts
type AcceptanceCriterionSeed = {
  id: string
  featureId: string | null
  sourceRequirementIds: string[]
  title: string
  given: string
  when: string
  then: string
}

type AcceptanceCriteriaGenerationResult = {
  projectId: string
  sourcePrdRevision: string
  sourceFeatureRevision: string
  criteria: AcceptanceCriterionSeed[]
}
```

Adapt to actual repository conventions.

This is a transitional handoff, not the final complete F15 domain model.

Do not assign a feature ID when the relationship cannot be established from available project data.

Do not invent criteria that contradict the actual PRD.

Do not generate a fixed twenty-four criteria simply because the Fintrack reference displays that count.

Use source-backed Fintrack fixtures where appropriate and context-appropriate deterministic mock seeds for other projects.

Do not generate Tasks yet.

On successful generation:

- Commit one valid generation result.
- Preserve current project identity.
- Preserve PRD content and history.
- Associate criteria with the actual source revision.
- Update planning-stage and artifact-availability information.
- Navigate to the established or temporary F15 destination.

Do not implement the actual AC editor in F14.

## 70. AC generation failure

Use:

```text
38902 — AC Generation Failed / Light
60671 — Dark counterpart
```

Approved copy:

```text
Couldn't generate acceptance criteria

Your PRD content and revision history are preserved.

Back to PRD
Try again
```

Back to PRD:

- Restores the actual current document.
- Preserves document history.
- Preserves relevant assistant conversation and proposals.
- Does not create a new PRD.

Try again:

- Retries the appropriate current valid generation input.
- Preserves project identity.
- Prevents duplicate artifact creation.

Do not replace an existing valid AC artifact with incomplete failure data.

## 71. Cancellation and stale-result protection

The generation screen contains Cancel.

Reuse the established F12–F13 cancellation behavior.

On cancellation:

- Abort or invalidate the active mock operation.
- Preserve the current PRD.
- Preserve Version History.
- Return to the recoverable document workspace.
- Do not commit incomplete generated criteria.

A result is only valid for its actual:

- Project identity.
- Document identity.
- PRD revision.
- Relevant feature revision.
- Operation identity.

Reject obsolete results.

Do not allow a late successful result to navigate into F15 after cancellation or after switching projects.

Do not introduce real background-job cancellation APIs or usage refunds.

---

# Part K — Responsive Design & Appearance

## 72. Desktop

Preserve the actual four-region workspace composition.

The user must be able to:

- Close and reopen AI Assistant.
- Close and reopen the outline.
- Open Project Context.
- Open Version History.
- Enter focused editing.
- Review AI changes.
- Compare document versions.

Do not rebuild separate independent editor instances for each layout state.

Ensure the editor has correct available width.

Avoid panel overlays that obscure the current document unnecessarily.

## 73. Tablet

Use:

```text
38682 — PRD Workspace / Tablet
60451 — Dark counterpart
```

Reference viewport: 768 × 1024px.

The actual source retains:

- Global topbar.
- Compact artifact tabs.
- 50px left navigation rail.
- 718px editor region.
- Formatting toolbar.
- Outline action.

The source shortens Acceptance Criteria to AC.

Do not force the full Desktop four-column layout into Tablet.

AI Assistant, Project Context, and Version History must remain accessible through an appropriate responsive panel treatment.

Use existing shared overlay primitives where necessary.

Do not invent a second Tablet editor implementation.

## 74. Mobile

Use:

```text
38758 — PRD Workspace / Mobile
60527 — Dark counterpart
```

Reference viewport: 390 × 844px.

The source contains:

- Compact project header.
- PRD / AC / Tasks tabs.
- Compact formatting controls.
- Document reading content.
- Bottom action region.

Approved bottom actions:

```text
AI assistant
Outline
More
```

Use the existing responsive architecture.

Resolve source ellipsis triggers using the approved explicit More action treatment.

Do not hide essential functionality simply because it is omitted from the representative Mobile artboard.

The More action should provide the smallest necessary access to source-supported actions that cannot fit in the compact topbar or formatting toolbar.

Do not add an unrelated Mobile navigation system.

### Mobile document content

The Mobile artboard shows shortened sample body text.

Treat it as a representative responsive composition.

Do not truncate or replace the real PRD when switching to Mobile.

The actual complete document must remain accessible.

Do not maintain separate Desktop and Mobile versions of the PRD content.

Ensure:

- Natural paragraph wrapping.
- Reachable toolbar actions.
- Keyboard-aware viewport sizing.
- Bounded table overflow.
- Usable text selection.
- Accessible controls.
- No unintended horizontal page overflow.

## 75. Mobile AI Assistant

Use:

```text
38783 — Mobile AI Assistant
60552 — Dark counterpart
```

The source uses a full-height assistant presentation.

Preserve:

- Header.
- Close action.
- Conversation content.
- Proposed changes card.
- Bottom composer.

Opening or closing Mobile Assistant must preserve the current document and editing state.

Do not create a separate Mobile conversation history.

The same proposal must be reviewable from both Desktop and Mobile.

## 76. Mobile Diff Preview

Use:

```text
38801 — Mobile Diff Preview
60570 — Dark counterpart
```

Approved composition:

- Review proposed changes heading.
- Close action.
- Unified changed-section content.
- Bottom Discard and Apply changes actions.

Use unified review as the primary Mobile comparison treatment.

The Mobile reference shows a representative changed section.

Render all actual affected sections, not only the first change.

Keep review actions accessible when content is long.

Do not hide important changes behind a truncated preview.

The same proposal-validation and application rules apply on Mobile.

Do not implement a simplified unsafe Mobile apply operation.

## 77. Light and Dark appearance

Reuse the existing F02 appearance mechanism.

Inspect actual theme counterparts for:

- Global topbar.
- Left navigation rail.
- Secondary panels.
- Document background.
- Document typography.
- Formatting toolbar.
- Selection toolbar.
- Slash menu.
- Tables.
- Selected-text context.
- Assistant messages.
- Proposal cards.
- Diff highlights.
- Version History.
- Historical preview.
- Context notices.
- Recovery feedback.

Use semantic tokens and source-supported localized semantic colors.

Do not invert the complete document.

Do not introduce a PRD-specific theme store.

Theme changes must preserve:

- Current document.
- Editing selection.
- Unsaved content.
- Reading position.
- Assistant conversation.
- Current instruction draft.
- Pending proposal.
- Active comparison.
- Selected historical version.
- Open panels.
- Pending asynchronous operations.

Do not remount the live Tiptap editor merely because appearance changes.

---

# Part L — Engineering & Visual Quality

## 78. Suggested source organization

Adapt to existing repository conventions.

A reasonable direction is:

```text
src/
├── components/
│   └── layout/
│       └── main-workspace/
│           ├── workspace-layout.tsx
│           ├── workspace-topbar.tsx
│           ├── artifact-tabs.tsx
│           ├── workspace-rail.tsx
│           └── workspace-panel.tsx
│
├── features/
│   └── prd/
│       ├── editor/
│       │   ├── prd-editor.tsx
│       │   ├── editor-extensions.ts
│       │   ├── formatting-toolbar.tsx
│       │   ├── block-controls.tsx
│       │   ├── slash-menu.tsx
│       │   └── selection-toolbar.tsx
│       ├── assistant/
│       │   ├── assistant-panel.tsx
│       │   ├── assistant-composer.tsx
│       │   ├── selected-context.tsx
│       │   └── proposal-card.tsx
│       ├── diff/
│       │   ├── document-diff.ts
│       │   ├── unified-diff.tsx
│       │   └── side-by-side-diff.tsx
│       ├── history/
│       │   ├── version-history.tsx
│       │   ├── historical-preview.tsx
│       │   └── restore-version-dialog.tsx
│       ├── context/
│       ├── components/
│       ├── domain/
│       └── prd-workspace.tsx
│
├── services/
│   ├── Existing project service
│   └── mock/
│       ├── prd-assistant.ts
│       └── acceptance-criteria-generation.ts
│
└── routes/
    └── Existing project artifact routes
```

These names are illustrative.

Do not create empty files or excessive abstraction layers.

Keep shared Main Workspace chrome reusable for F15 and F16.

Keep Tiptap-specific behavior inside the PRD feature.

Do not force future AC and Tasks workspaces to use the rich-text editor.

Keep document comparison and version persistence logic independent from individual rendering components where useful.

## 79. Performance

Tiptap must be loaded only for routes that actually require the document editor.

Do not eagerly import it through:

- Public website modules.
- Dashboard preview components.
- Feature Canvas.
- Shared application navigation.

Avoid expensive whole-document processing on every render.

Requirements:

- Stable editor instance.
- Scoped editor-state subscriptions.
- Memoized appropriate UI components.
- Efficient heading extraction.
- Debounced persistence.
- No full JSON serialization for selection-only changes.
- No unnecessary whole-document comparison during ordinary typing.
- No synchronous generation work blocking editing.
- No unnecessary large history copies on pointer movement.

Historical preview and diff views should render only when needed.

Do not keep several full-size live editable Tiptap instances mounted without reason.

Preserve the F01 server/client import boundaries.

Do not import actual AI provider modules, database drivers, Better Auth server modules, payment SDKs, or durable worker code into the frontend.

## 80. Accessibility

Implement:

- Accessible artifact navigation.
- Accessible formatting buttons.
- Meaningful active-format indicators.
- Keyboard-operable menus.
- Accessible editor labeling.
- Proper semantic document headings.
- Keyboard-operable slash menu.
- Accessible link and table controls.
- Visible focus states.
- Accessible selected-text actions.
- Appropriate assistant loading announcements.
- Accessible diff addition/removal markers.
- Read-only historical preview semantics.
- Dialog focus management.
- Accessible error recovery.
- Reduced-motion support.

Do not intercept native text Undo using unrelated canvas shortcuts.

Do not move keyboard focus away from the editor on every autosave.

Do not read every incoming assistant token through an excessively noisy live region.

Do not expose decorative artwork as redundant interactive content.

## 81. Anti-slop requirements

The implementation target is the actual approved Specenter document workspace.

Do not introduce:

- Generic Notion redesign.
- Oversized document cards.
- Decorative gradient panels.
- Excessive rounded corners.
- Fake paper-page shadows.
- Random editor toolbars.
- Unrequested AI model selectors.
- Generic dashboard KPI cards.
- Marketing banners inside the workspace.
- Fake token counters.
- AI confidence percentages.
- Invented version events.
- Decorative status dots.
- Three-dot action menus.
- Three-dot loading animations.
- Fake typing delays.
- Unrequested collaboration controls.
- Automatic AI rewriting without review.
- Fake diff content.
- Fake save-success states.
- Fake artifact synchronization.

Preserve meaningful source visual details.

Functional document list bullets are not prohibited decorative separators.

Explicit addition/removal markers are legitimate diff information.

Do not remove these functional elements under an overly broad interpretation of ZERO DOTS.

---

# Part M — Verification & Completion

## 82. Automated quality checks

Run the existing project checks:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Use `pnpm check` where appropriate.

Resolve genuine failures introduced by F14.

Do not weaken compiler options, lint rules, formatting rules, or existing tests.

Use the established automated testing infrastructure.

Add focused meaningful tests for the following critical behavior.

### Document initialization

- F13 seed initializes the document once.
- Existing saved PRD takes precedence over the initial seed.
- Invalid seed data is recoverable.
- Opening the route does not regenerate the document.
- Project switching does not leak document content.
- Stable section identity survives ordinary edits.

### Editor operations

- Paragraph and heading conversion.
- Supported text formatting.
- List commands.
- Table editing.
- Link handling.
- Block insertion.
- Block movement preserving identities.
- Duplicate block identities are prevented.
- Outline derives from actual headings.
- Formatting commands modify actual document content.

### Persistence

- Meaningful edits schedule saves.
- Selection-only changes do not create document saves.
- Older saves cannot overwrite newer revisions.
- Save status reflects the latest working revision.
- Save failure preserves live content.
- Retry persists appropriate current content.
- Ordinary reload restores the actual saved PRD.
- Deleted projects cannot be recreated by stale saves.

### AI Assistant

- Whitespace-only requests are rejected.
- Selected-text context resolves correctly.
- Different supported requests produce appropriate mock outcomes.
- Informational responses do not modify the document.
- Proposal creation does not modify the document.
- Stop invalidates late results.
- Conversations remain associated with the correct project.
- Request failure preserves instruction and conversation.

### Proposal review

- Actual differences derive from actual base and proposed content.
- Changed-section counts are accurate.
- Unified and side-by-side modes refer to the same proposal.
- Closing review does not apply changes.
- Discard leaves document content unchanged.
- Valid Apply creates the expected document revision.
- Apply failure preserves the current document.
- Duplicate Apply is prevented.
- Manual edits invalidate stale proposals.
- Unsaved edits also invalidate stale proposals.
- Retry cannot bypass outdated-proposal validation.

### Version History

- Initial generated version exists once.
- Historical snapshots are immutable.
- Historical preview cannot autosave over the live document.
- Manual checkpoints do not create one version per keystroke.
- AI-assisted application creates appropriate revision metadata.
- Compare with current uses actual selected and current versions.
- Restore confirmation works.
- Restore preserves the pre-restore current document.
- Restore creates a new current revision.
- Existing historical entries are not destroyed.
- Failed restoration preserves recoverable state.

### Context and downstream synchronization

- Material upstream changes are detected.
- Canvas positioning alone does not invalidate document context.
- Keep current document does not silently rewrite requirements.
- Existing affected AC artifacts receive appropriate review metadata.
- Ungenerated artifacts do not receive misleading review status.
- Project-card PRD preview derives from actual document content.
- Requirement references remain stable where applicable.

### Export and AC generation

- Markdown export uses current document content.
- Supported headings, lists, links, and tables serialize correctly.
- Filename generation is safe.
- Export does not consume mock AI usage.
- Generate AC uses the latest committed PRD.
- Unaccepted proposals are excluded from generation input.
- AC generation failure preserves PRD and history.
- Cancellation rejects late generation results.
- Successful generation commits one coherent F15 handoff.
- No Task artifacts are created prematurely.

Use deterministic controlled test outcomes.

Do not add random error rates or public debug selectors.

Do not write superficial tests that only assert static labels.

## 83. Browser verification boundary

Comprehensive browser QA remains assigned to F26.

Do not begin a full browser QA campaign during F14.

Verify pure domain logic, supported editor commands, schema behavior, and relevant component integration using the current test infrastructure.

Document browser-dependent behavior that remains unverified.

Important F26 cases:

- Actual rich-text selection.
- Formatting toolbar selection preservation.
- Slash-menu positioning.
- Block drag behavior.
- Table editing.
- Link interaction.
- Scrollable document layout.
- Assistant panel toggling.
- Outline navigation.
- Focused editing.
- Diff preview.
- Version History and read-only isolation.
- Restore confirmation.
- Keyboard shortcuts.
- Theme switching while typing.
- Mobile keyboard behavior.
- Mobile assistant and diff overlays.
- Actual Markdown file download.

Do not claim that successful compilation proves pixel-perfect visual fidelity.

Do not claim actual browser or device testing that was not performed.

## 84. Source coverage

Account for all 40 relevant FigCraft frames.

Distinguish:

- Actual workspace screens.
- Layout variants.
- Interaction reference sheets.
- Theme variants.
- Responsive variants.
- Recovery states.
- Generation states.

Verify source coverage for:

- Shared Main Workspace shell.
- Global topbar.
- Left rail.
- Independent assistant and TOC visibility.
- Focused editing.
- Actual formatting controls.
- Block controls.
- Slash menu.
- Selected-text toolbar.
- Tables.
- AI assistant quick actions.
- Contextual editing.
- Proposed changes.
- Unified and side-by-side review.
- Outdated and failed proposals.
- Version History.
- Historical preview.
- Comparison.
- Restore confirmation.
- Project Context.
- Upstream and downstream review notices.
- Markdown export.
- Mobile workspace.
- Mobile Assistant.
- Mobile Diff.
- Recovery states.
- AC generation transition.

Document source conflicts and minimal runtime decisions.

Do not invent source frame IDs.

Do not rewrite the original FigCraft archive.

## 85. Strict scope exclusions

Do not implement:

- Actual LLM requests.
- Production AI prompt orchestration.
- Actual model streaming infrastructure.
- Durable server jobs.
- Production usage accounting.
- Paid AI features.
- Tiptap Cloud.
- Real-time collaboration.
- Multi-user document editing.
- WebSocket synchronization.
- Actual Acceptance Criteria editor.
- Structured AC management UI.
- Task Canvas.
- Dagre layout.
- Kanban.
- Coding-agent execution.
- CLI execution.
- Full project-level export.
- Real payment functionality.
- Database schemas or migrations.
- Production authentication.
- Production deployment.

Do not:

- Reinitialize Specenter.
- Replace the approved Tiptap architecture.
- Rebuild Feature Canvas.
- Introduce a second project-data foundation.
- Recreate the appearance mechanism.
- Modify the original design archives.
- Upgrade dependencies unnecessarily.
- Require Docker, PostgreSQL, API keys, or external accounts.
- Start F15 automatically.

## 86. Acceptance criteria

F14 is complete when the following applicable conditions are satisfied.

### Main Workspace

- Shared artifact workspace shell exists.
- PRD, AC, and Tasks navigation respects actual artifact state.
- Assistant, Project Context, and Version History panels work.
- Assistant and TOC can close independently.
- Focused editing preserves document state.
- Existing account and project navigation are reused.

### Document editor

- Actual Tiptap rich-text editing works.
- Source formatting commands work.
- Block insertion and slash commands work.
- Block movement is functional.
- Selected-text toolbar works.
- Tables are editable.
- Dynamic outline reflects actual document structure.
- Stable requirement references are established.

### AI Assistant

- Quick actions and contextual editing work through the mock provider.
- Conversation state belongs to the correct project.
- Generation and Stop behavior work.
- AI output creates proposals rather than directly rewriting the PRD.
- Review uses actual content differences.
- Apply and Discard work.
- Outdated proposals cannot overwrite newer document edits.
- Failures preserve recoverable data.

### Version History

- Actual immutable versions exist.
- Historical preview is read-only.
- Comparison works.
- Restore requires the approved confirmation.
- Restore preserves current and previous document versions.
- Meaningful manual checkpoints avoid excessive version spam.

### Persistence and integration

- Current PRD persists through the canonical project service.
- Save indicator reflects actual persistence.
- Failed saves preserve editor content.
- Source context changes are detected.
- Downstream review metadata remains coherent.
- Dashboard previews reflect actual PRD data.
- Markdown export produces the actual current document.

### Responsive and engineering quality

- Desktop, Tablet, Mobile, Light, and Dark are implemented.
- Mobile Assistant and Diff Preview work.
- Existing design system is preserved.
- Editor dependencies remain route-scoped.
- Relevant automated checks pass.
- No real backend is required.
- Original FigCraft archives remain unchanged.

### F15 handoff

- Generate AC uses the actual confirmed PRD.
- Source generation and failure screens are implemented.
- Cancellation and retry work.
- Generation preserves PRD content and history.
- Successful generation creates one coherent AC seed.
- The actual AC workspace remains deferred to F15.

Only mark criteria as verified when corresponding evidence exists.

## 87. Completion report and F15 handoff

Create:

```text
docs/frontend/F14-handoff.md
```

Record concisely:

- Actual PRD route and Main Workspace architecture.
- Shared artifact navigation contract.
- Exact FigCraft references.
- Installed Tiptap packages and extension configuration.
- Context7 or official-documentation verification.
- Editor initialization and SSR boundary.
- Canonical document representation.
- Stable block and requirement identity strategy.
- Source feature traceability.
- Supported formatting and block operations.
- Dynamic outline behavior.
- Assistant request and conversation contracts.
- Proposal model and application transaction.
- Diff calculation behavior.
- Outdated proposal policy.
- Version History model.
- Manual checkpoint policy.
- Read-only historical preview.
- Restore behavior.
- Autosave and failure recovery.
- Upstream context acknowledgment policy.
- Downstream artifact review metadata.
- Markdown export behavior and limitations.
- Responsive overlay decisions.
- Source conflicts and minimal resolutions.
- AC generation operation and seed contract.
- Actual quality-check results.
- Genuine unresolved limitations.
- Browser-dependent cases deferred to F26.

Clearly distinguish completed implementation, intentionally deferred functionality, unverified browser behavior, and genuine blockers.

Do not duplicate this entire prompt.

Do not manufacture another hardening phase for minor preferences or functionality intentionally assigned to F15 or F26.

Stop after completing F14.

The next task is F15 — Acceptance Criteria Workspace, Structured Given/When/Then Editing, Requirement Traceability, Coverage Review, AI Assistant & Structured Diff.

Implement the actual approved Specenter document workspace with reliable rich-text editing, recoverable project-owned persistence, transparent AI proposal review, immutable Version History, and a coherent Acceptance Criteria handoff. Do not substitute static UI mockups or automatically overwrite user-authored requirements.
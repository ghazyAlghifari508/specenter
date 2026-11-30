# F14 Frontend Handoff — Main Workspace, PRD Editor, Tiptap Integration, AI Assistant, Diff Review & Version History

> F25 update: the temporary `AcHandoffPage` was removed; `/projects/$projectId/ac` now renders the real Acceptance Criteria workspace. See [`F25-handoff.md`](./F25-handoff.md).

## Scope Implemented

F14 delivers the shared **Main Workspace** application shell and full **Product Requirements Document (PRD)** workspace at `/projects/$projectId/prd`, consuming F13 `initialPrdHandoff` (or seeding active workspace fixtures cleanly), integrating Tiptap v3 (`3.35.1`) rich-text editing with SSR-safe initialization, dynamic Table of Contents, scoped AI Assistant with proposal-only diff review (`Unified` and `Side-by-side`), immutable Version History with read-only historical preview and restoration, Project Context inspection and upstream drift detection, individual Markdown (`.md`) export, and abortable Acceptance Criteria generation transitioning to `/projects/$projectId/ac`.

## Route & Module Locations

- **Main Workspace Chrome**: `src/components/layout/main-workspace/` (`workspace-layout.tsx`, `workspace-topbar.tsx`, `artifact-tabs.tsx`, `workspace-rail.tsx`).
- **PRD Workspace Route**: `src/routes/_user/projects/$projectId/prd.tsx` -> `<PrdWorkspacePage />` (`src/features/prd/prd-workspace.tsx`), also wired into `src/features/discovery/project-resume-router.tsx`.
- **F15 Acceptance Criteria Handoff Route**: `src/routes/_user/projects/$projectId/ac.tsx` -> `<AcHandoffPage />` (`src/features/prd/ac-handoff-page.tsx`).
- **Schemas & Domain**:
  - `src/schemas/prd.ts` & `src/schemas/project.ts` (`PrdDocument`, `PrdVersion`, `PrdProposal`, `PrdConversation`, `ProjectPrdWorkspaceState`, `AcceptanceCriteriaGenerationResult`, `DownstreamArtifactStatus`).
  - `src/features/prd/domain/document-identity.ts`: Stable `blockId` assignment/deduplication, `extractTocHeadings`, `computeContentRevision`, `computeMeaningfulRequirementRevision`, and `reconcileSectionMappings`.
  - `src/features/prd/domain/document-seed.ts`: Single-run `initializePrdWorkspaceFromProject` respecting existing saved PRD precedence, F13 handoff, Fintrack source PRD, and context-accurate prototype seeding.
  - `src/features/prd/domain/context-sync.ts`: Upstream context drift detection ignoring non-material canvas positions, viewport, collapse, and theme state.
- **Tiptap Editor & Export**:
  - `src/features/prd/editor/editor-extensions.ts`: Verified against Context7 & installed `@tiptap/*` `3.35.1` types (`StarterKit`, `TableKit`, `Markdown`, `BlockIdentityExtension`, `isSafeLinkUrl`, `serializePrdJsonToMarkdown`).
  - `src/features/prd/editor/{prd-editor,formatting-toolbar,block-controls,slash-menu,selection-toolbar}.tsx` and `src/features/prd/components/export-dialog.tsx`.
- **AI Assistant, Diff Review, Version History & Recovery**:
  - `src/features/prd/assistant/` (`assistant-panel.tsx`, `assistant-composer.tsx`, `selected-context.tsx`, `proposal-card.tsx`).
  - `src/features/prd/diff/` (`document-diff.ts`, `unified-diff.tsx`, `side-by-side-diff.tsx`).
  - `src/features/prd/history/` (`version-history.tsx`, `historical-preview.tsx`, `restore-version-dialog.tsx`).
  - `src/features/prd/context/project-context-panel.tsx`, `src/features/prd/components/{table-of-contents,prd-recovery-states,ac-generation-state}.tsx`.
- **Services**: `src/services/projects.ts`, `src/services/mock/projects.ts`, `src/features/projects/hooks/use-projects.ts` (`savePrdWorkspace`, `completePrdAndGenerateAc`), `src/services/prd-assistant.ts` + `mock/prd-assistant.ts`, `src/services/acceptance-criteria-generation.ts` + `mock/acceptance-criteria-generation.ts`.

## Key Architecture & Policy Decisions

1. **Tiptap Ownership & SSR Boundary**: `useEditor` uses `immediatelyRender: false` and `StarterKit` (v3.35.1 includes `Link`, `Underline`, `Strike`, `UndoRedo`). Live editing is owned by Tiptap; `ProjectPrdWorkspaceState` persists via `mockProjectService` and TanStack Query with sequence/revision guards preventing out-of-order saves.
2. **Proposal-Only AI Boundary**: Assistant responses never directly mutate the PRD. Proposals remain tied to `baseRevision`; any manual (even unsaved) edit invalidates conflicting `'ready'` proposals as `'outdated'` (`Proposal outdated — document changed`).
3. **Version History & Manual Checkpoints**: Initial generation, AI proposal application, and restoration create immutable snapshots. Manual typing coalesces checkpoints at `>= 60s` intervals or commit/navigation boundaries without spamming one version per keystroke. Restoring a version preserves the pre-restore working document in Version History.
4. **Upstream/Downstream Sync**: Meaningful requirement revisions (ignoring bold/italic-only formatting) mark already-generated Acceptance Criteria as `acNeedsReview: true`; ungenerated artifacts never receive `"Needs review"`.
5. **ZERO DOTS Compliance**: Replaced toolbar ellipsis with explicit `SlidersHorizontal` menu, used `-` separators in Version History, and preserved functional bullet lists and `Saving...` text punctuation.

## Verification & F15 / F26 Boundary

- **Verified by automated tests**: Document initialization & precedence, block identity deduplication, meaningful vs presentational revision hashing, rich-text diff calculation, Markdown export, upstream drift isolation, AI proposal -> diff review -> apply -> Version History restore, and AC generation handoff.
- **Deferred to F15**: Full Given/When/Then AC editing workspace, AC diff review, coverage metrics, and Task generation.
- **Deferred to F26**: Live multi-browser visual verification (selection preservation during toolbar menus, drag-and-drop block reordering, mobile virtual keyboard scrolling, actual `.md` browser file download).

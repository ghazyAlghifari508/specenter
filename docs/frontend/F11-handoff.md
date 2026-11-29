# F11 Frontend Handoff — Idea Composer, AI-Assisted Discovery & Draft Resume

## Scope Implemented

F11 delivers the dedicated pre-workspace shell, Idea Composer (`/projects/new`), mock Idea Analysis & recovery states, adaptive Discovery Question Engine (`DQ01`–`DQ06` + category-matched / generic question flows), Review & Inline Edit screen, Idea revision reconciliation, Draft Resume (`/projects/$projectId` & `/projects/$projectId/discovery`), and the F12 Tech Stack handoff boundary (`/projects/$projectId/tech-stack`).

## Routes & Architecture

- **`src/routes/_user/projects/new.tsx`** (`NewProjectHandoffPage` -> `<IdeaComposerPage />`): Renders outside the Dashboard sidebar inside `<PreWorkspaceLayout />`. Reads `specenter.pending-idea` (`F04 -> F09 -> F10 -> F11`) without auto-submitting or prematurely creating a project record, and clears `specenter.pending-idea` only after initialization succeeds.
- **`src/routes/_user/projects/$projectId.tsx`** & **`src/routes/_user/projects/$projectId/index.tsx`**: Preserves F10 `ProjectWorkspaceHandoffPage` contract while routing `'idea'` / `'discovery'` drafts cleanly into `<DiscoveryPage />` (with `"Resumed from your saved draft."` banner when saved progress exists) and `'tech-stack'` into `<TechStackHandoffPage />`.
- **`src/routes/_user/projects/$projectId/discovery.tsx`**: Dedicated Discovery Workspace route (`Question X of N`, recovery states, Review, inline editing, Idea update dialog).
- **`src/routes/_user/projects/$projectId/tech-stack.tsx`**: Minimal F12 boundary displaying `ConfirmedDiscoveryContext` persisted via `completeDiscovery()`. No Tech Stack recommendations or Feature Canvas UI are rendered in F11.

## Schemas, Fixtures & Mock Persistence Contract

- **`src/schemas/discovery.ts`**:
  - `DiscoveryQuestion`, `DiscoveryAnswer` (`selectedIds`, `otherSelected`, `otherText`, `customItems`, `freeText`, `uncertain`, `optionalDeclined`), `DiscoveryDraft`, and `ConfirmedDiscoveryContext`.
  - Pure deterministic helpers: `isAnswerProvided`, `canAdvanceQuestion`, `formatDiscoveryAnswerForReview`, `buildConfirmedDiscoveryContext`, and `reconcileDiscoveryAnswers` (preserves unaffected or ID-compatible answers when an idea is updated; flags modified required items rather than blindly wiping everything or keeping incompatible selections).
- **`src/schemas/project.ts`** & **`src/services/mock/projects.ts`**:
  - Added backwards-compatible optional `discoveryDraft` and `confirmedDiscovery` fields onto `ProjectRecordSchema` in `MOCK_PROJECTS_STORAGE_KEY = 'specenter.mock-projects.v2'`.
  - Extended `ProjectService` / `createMockProjectService()` with `createDraftProject`, `saveDiscoveryDraft`, and `completeDiscovery`. Retrying failed analysis reuses the existing project ID without creating duplicates.
- **`src/services/discovery.ts`** & **`src/services/mock/discovery.ts`**:
  - `DiscoveryService.analyzeIdea` supports `AbortSignal` cancellation and deterministic outcomes (`'success' | 'failed' | 'network-interrupted' | 'insufficient-usage'`), plus optional `prepareFollowUp` hook for follow-up loading states without random timers or synthetic failures.
- **`src/features/discovery/content/discovery-fixtures.ts`**:
  - Preserves exact Fintrack 6-question source fixture (`DQ01`–`DQ06`) when finance/expense/budget/Fintrack concepts are detected, while assigning domain-appropriate names and question sets for `learning`, `ecommerce`, `project-management`, and `generic` app ideas.

## Deliberate Design & Copy Adaptations

- **Mobile Stage Indicator (`src/components/layout/pre-workspace/project-stage-indicator.tsx`)**: Replaced decorative middle-dot (`·`) separators from the FigCraft mobile frame (`28959`) with clean `/` hairline delimiters in accordance with Specenter copy/typography hygiene rules.
- **Insufficient AI Usage Eligibility (`src/features/discovery/components/analysis-state.tsx`)**: Defaults to Free-tier eligible copy (`"Upgrade your plan to continue with AI. Manual editing remains available."`) per F05 tier rules, switching to `"Add extra usage or upgrade your plan to continue with AI. Manual editing remains available."` for `'pro'` / `'max'` tiers with `"View plans"` linking to `/billing`.
- **Lightweight SVG/CSS Illustrations**: `PlanningArtwork`, `AnalysisArtwork`, `IllustratedChoiceVisual` (`DQ01` 4-card illustrations hidden on Mobile `sm:flex`, `DQ04` compact record icons) are crisp semantic HTML/CSS/SVG visuals without canvas/bundle overhead and respect `prefers-reduced-motion`.

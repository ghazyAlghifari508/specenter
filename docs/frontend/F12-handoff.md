# F12 Frontend Handoff — Tech Stack Selection, Comparison, Compatibility & F13 Generation

> F25 update: the temporary `FeatureCanvasHandoffPage` was removed; `/projects/$projectId/features` now renders the real Feature Canvas. See [`F25-handoff.md`](./F25-handoff.md).

## Scope Implemented

F12 delivers the complete Tech Stack Selection experience under `PreWorkspaceLayout`: asynchronous mock stack recommendations (`complete`, `partial`, `manual-only`, failure/cancellation recovery), reusable category selection dialogs with instant search, detail drawers, side-by-side comparison tables, custom technologies and categories, deterministic compatibility evaluation & conflict resolution, project-owned revision tracking & requirements-change refresh, and the mock Feature Generation handoff to `/projects/$projectId/features`.

## Route & Module Locations

- **Route**: `src/routes/_user/projects/$projectId/tech-stack.tsx` -> `<TechStackPage />` (`src/features/tech-stack/tech-stack-page.tsx`).
- **F13 Handoff Route**: `src/routes/_user/projects/$projectId/features.tsx` -> `<FeatureCanvasHandoffPage />` (`src/features/tech-stack/feature-canvas-handoff-page.tsx`), wired cleanly from `src/features/discovery/project-resume-router.tsx`.
- **Schemas & Revisions**: `src/schemas/tech-stack.ts` (`ProjectTechStackDraft`, `TechStackBaseline`, `CompatibilityResult`, `FeatureGenerationHandoff`, `computeDiscoveryRevision`, `computeStackRevision`, `deriveModifiedCount`) integrated onto `ProjectRecordSchema` in `src/schemas/project.ts`.
- **Catalog & Fixtures**:
  - `src/features/tech-stack/content/technology-catalog.ts` (19 source brand marks imported from `src/assets/logos/tech-*.svg`, aliases, Fintrack database/framework details, 6 additional categories, exact Database & Framework comparison matrices).
  - `src/features/tech-stack/content/recommendation-fixtures.ts` (`Fintrack Web`, `Campus Hub Mobile`, `Ledger API Backend`, neutral generic fallback, `partial` 4/6 recovery fixture, `manual-only` fixture, and F13 `FeatureSeedNode[]` generator).
- **Compatibility Checker & Resolution**: `src/features/tech-stack/compatibility-rules.ts` (pure logic isolated from UI components).
- **Mock Service & Persistence**: `src/services/tech-stack.ts`, `src/services/mock/tech-stack.ts`, `src/services/projects.ts` (`saveTechStackDraft`, `completeTechStackAndGenerateFeatures`), and `src/features/projects/hooks/use-projects.ts`.

## Design & State Decisions

1. **Original Recommendation Baseline vs Derived Modified State**: `draft.baseline` remains immutable after generation while `deriveModifiedCount(draft)` derives `"Selected stack (N modified)"` purely by comparing `draft.selections` against `draft.baseline.items`. Restoring `Next.js` or `PostgreSQL` automatically clears the `Modified` badge.
2. **Conservative Reset to Recommended Policy**: Clicking `"Reset to recommended"` restores every category covered by `draft.baseline` while conserving user-added optional or custom categories and custom technologies cataloged in them.
3. **Requirements-Change Detection & Merge Policy**: `computeDiscoveryRevision(confirmedDiscovery)` digests confirmed idea + Q&A text (ignoring project renames and timestamps). When confirmed discovery changes, `<TechStackRecoveryBanner kind="requirements-changed">` prompts `"Refresh recommendations"`, which updates the baseline while keeping user-modified overrides where categories still apply and removing obsolete categories that carry no user custom technology.
4. **Compatibility Rules & Progression Policy**:
   - Known ecosystem matrix evaluates `frontend` (`React` / `Vue.js`) vs `framework` (`Next.js` / `TanStack Start` / `Nuxt`). Any committed change invalidates compatibility (`stackRevision` mismatch -> `"Technology choices have changed."`).
   - Blocking ecosystem conflicts block `"Generate features ->"` until resolved via `<CompatibilityResolutionDialog />` or manual change.
   - Custom technologies / custom categories evaluate cleanly as `'unverified'` (`"Compatibility not verified"` — never auto-marked compatible or broken) and remain non-blocking for generation.
5. **Cancellation & Stale Guard**: Active async operations (`recommendStack`, `checkCompatibility`, `generateFeatures`) use `AbortController` + monotonically increasing request tokens + `stackRevision`/`discoveryRevision` checks so late results cannot mutate newer selections or advance cancelled screens.

## Deferrals & F13 Prerequisites

- **Deferred to F13+**: Interactive React Flow Feature Canvas, ELK layout, PRD/Acceptance Criteria generation, Task Canvas, and real backend AI endpoints or dependency installation.
- **Available to F13**: Every project completing `"Generate features ->"` transitions to `planningStage: 'features'` with persisted `confirmedDiscovery`, `techStackDraft`, and `featureGenerationHandoff` (`operationId`, `discoveryRevision`, `stackRevision`, and `seedNodes` following `Root -> Module -> Feature -> Subfeature` from FigCraft `32931`) ready on `ProjectRecord`.

# F13 Frontend Handoff — Interactive Feature Canvas, Hierarchy Management, React Flow & ELK Auto Layout

> F25 update: the temporary `PrdHandoffPage` was removed; `/projects/$projectId/prd` now renders the real PRD workspace. See [`F25-handoff.md`](./F25-handoff.md).

## Scope Implemented

F13 delivers the complete interactive **Feature Canvas** workspace at `/projects/$projectId/features`, consuming the persisted `featureGenerationHandoff` from F12 once, managing editable feature hierarchies with undo/redo, ELK Web Worker auto layout, React Flow v13 canvas controls and trackpad/keyboard gestures, responsive inspectors, mobile hierarchy outline, 7 recovery states, and the abortable initial PRD generation handoff to `/projects/$projectId/prd`.

## Route & Module Locations

- **Feature Canvas Route**: `src/routes/_user/projects/$projectId/features.tsx` -> `<FeatureCanvasPage />` (`src/features/feature-canvas/feature-canvas-page.tsx`).
- **Initial PRD Handoff Boundary (F14 entry)**: `src/routes/_user/projects/$projectId/prd.tsx` -> `<PrdHandoffPage />` (`src/features/feature-canvas/prd-handoff-page.tsx`), also wired into `src/features/discovery/project-resume-router.tsx` for `'features'` and `'workspace'` (`initialPrdHandoff`) resume stages.
- **Schemas & Domain Core**:
  - `src/features/feature-canvas/domain/hierarchy-schema.ts`: Zod schemas for `FeatureHierarchyNode`, `ProjectFeatureCanvasState`, `InitialPrdHandoff`, `NODE_DIMENSIONS_BY_KIND`, and `computeHierarchyRevision`.
  - `src/features/feature-canvas/domain/hierarchy-validation.ts`: Central hierarchy invariants (`validateHierarchy`, `validateMoveNode`, `getDescendantIds`, `collectSubtreeWithRoot`).
  - `src/features/feature-canvas/domain/hierarchy-selectors.ts`: Top-level module/feature counts, collapsed subtree & derived edge projections, case-insensitive search + ancestor expansion, and `buildInitialCanvasStateFromHandoff` (never substituting Fintrack on non-Fintrack apps).
  - `src/features/feature-canvas/domain/hierarchy-commands.ts`: Atomic immutable CRUD, subtree duplication, branch delete, drag position commits, and invalid-parent repair commands.
- **Zustand Store & Bounded History**:
  - `src/features/feature-canvas/store/canvas-history.ts` & `src/features/feature-canvas/store/feature-canvas-store.ts`: Project-scoped state, 50-frame undo/redo stack covering structural/position/Auto Layout commits cleanly without selection/viewport/collapse noise, and stale layout operation guards.
- **ELK Web Worker Layout**:
  - `src/features/feature-canvas/layout/elk-layout.ts`, `elk.worker.ts`, and `layout-worker.ts`: Real `elkjs` Web Worker calculation (with JSDOM/SSR `elkjs/lib/elk.bundled.js` fallback) preserving top-down `Root -> Horizontal Modules -> Vertical Features & Indented Subfeatures` across large graphs without overlaps.
- **React Flow Canvas, Nodes, Inspectors & Dialogs**:
  - `src/features/feature-canvas/components/canvas-shell.tsx`: `50px` topbar (`Specenter / <project.name>`, stage breadcrumb, save status, `Save & exit`, `Generate PRD`) and `42px` toolbar (`<M> modules - <N> features`, inline search, Undo/Redo, `Auto layout`, mobile `Outline` toggle).
  - `src/features/feature-canvas/components/nodes/`: Four memoized custom React Flow node types (`ProjectCanvasNode`, `ModuleCanvasNode`, `FeatureCanvasNode`, `SubfeatureCanvasNode`) with zero three-dot buttons, `nodrag nopan nowheel` controls, collapse badges, and drop-target rings.
  - `src/features/feature-canvas/components/feature-flow.tsx`, `floating-tools.tsx`, `canvas-zoom-controls.tsx`, `feature-search.tsx`: Scoped `@xyflow/react/dist/style.css` import, `<Background variant={BackgroundVariant.Dots} />`, `<MiniMap />`, trackpad pan (`panOnScroll`), pinch/Cmd+Ctrl zoom, Space+drag with window blur cleanup, V/H/Cmd+Z/Cmd+Shift+Z/Delete/Escape shortcuts, and semantic drop-onto-target reparenting.
  - `src/features/feature-canvas/components/inspectors/` (`NodeInspector`, `MultiSelectInspector`), `dialogs/` (`NodeFormDialog`, `MoveNodeDialog`, `DeleteBranchDialog`, `NodeContextMenu`), `hierarchy-outline.tsx`, `hierarchy-recovery.tsx`, and `prd-generation-state.tsx`.
- **Services & Persistence**:
  - `src/services/projects.ts`, `src/services/mock/projects.ts`, and `src/features/projects/hooks/use-projects.ts`: Added `saveFeatureCanvas` (syncing canonical `project.name` and library preview counts) and `completeFeaturesAndGeneratePrd`.
  - `src/services/prd-generation.ts` and `src/services/mock/prd-generation.ts`: Mock `PrdGenerationService` producing the 8 initial PRD sections + traceability list with `AbortSignal` cancellation and plan-aware error outcomes.

## Design & State Decisions

1. **Canonical Single Source of Truth**: Both `<FeatureFlow />` and Mobile `<HierarchyOutline />` read and mutate the exact same `useFeatureCanvasStore` hierarchy and `collapsedIds`.
2. **Handoff Read-Once Semantics**: `buildInitialCanvasStateFromHandoff` seeds `featureCanvasState` only when a project has no saved canvas state yet, ensuring reloads and exits preserve edited hierarchies, node coordinates, and collapse states.
3. **Requirements-Change Conservative Merge**: When Discovery or Tech Stack revisions drift from `canvasState.discoveryRevision`/`stackRevision`, `"Update features"` merges only newly discovered modules/features while preserving manual user edits, descriptions, priorities, and IDs.
4. **Scoped Lazy Dependencies**: `@xyflow/react` CSS and `elkjs` Web Worker stay isolated inside the lazy Feature Canvas route chunk, keeping landing and dashboard bundles clean.

## Deferrals & F14 Prerequisites

- **Deferred to F14**: Full Tiptap collaborative/rich-text PRD editing, inline AI section rewrites, export formats, and acceptance criteria generation.
- **Available to F14**: Approved projects transitioning through `"Generate PRD"` persist validated `featureCanvasState` and a populated `initialPrdHandoff` (8 seeded sections + `featureTraceability`) on `ProjectRecord` with `planningStage: 'workspace'`.

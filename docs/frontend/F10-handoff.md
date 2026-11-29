# F10 — User Application Shell, Dashboard & Project Management Handoff

## Scope & Route Map

- **Protected Authenticated Boundary (`src/routes/_user.tsx`):** Consumes F09 `useMockSessionStore` & `useMockSessionHydration`. Waits during `'initializing'`, directs `'unauthenticated'` users to `/login?redirect=...`, and directs incomplete onboarding to `/onboarding` without F11–F20 UI leakage.
- **Dashboard Library Chrome (`src/routes/_user/_dashboard.tsx`):** Wraps only project-library routes with `<DashboardLayout>` (`UserTopbar`, `DashboardSidebar`, `MobileNavigationDrawer`, and shared `DashboardProvider` context). Future planning/settings/billing routes sit directly under `_user` without inheriting the project-library sidebar.
- **Established User Routes:**
  - `/app` (`src/routes/_user/_dashboard/app/index.tsx`): **All projects** library (`ProjectLibraryPage mode="all"`). Preserves F09's post-onboarding `/app` destination.
  - `/app/archived` (`src/routes/_user/_dashboard/app/archived.tsx`): **Archived** library (`ProjectLibraryPage mode="archived"`).
  - `/projects/new` (`src/routes/_user/projects/new.tsx`): Minimal F11 Idea Composer handoff boundary (`NewProjectHandoffPage`), preserving F04 `specenter.pending-idea` cleanly without prematurely creating project records.
  - `/projects/$projectId` (`src/routes/_user/projects/$projectId.tsx`): Minimal F11–F16 resume boundary (`ProjectWorkspaceHandoffPage`), resolving stable project IDs and `planningStage` (`?stage=`) from the shared project store.
  - `/settings` (`src/routes/_user/settings.tsx`): Minimal F18 Account settings boundary.
  - `/billing` (`src/routes/_user/billing.tsx`): Minimal F19 Plan & billing boundary (shows `FREE` prototype tier + any unactivated F05 `specenter.selected-plan` intent).

## Project Data Architecture

- **Schema (`src/schemas/project.ts`):** `ProjectRecordSchema` (`id`, `ownerId`, `name`, `description`, `lifecycle`, `planningStage`, `isDraft`, `createdAt`, `updatedAt`, `archivedAt`, `mainPreview`, `acceptancePreview`, `taskGraphPreview`) and `PersistedProjectLibrarySchema` (`version: 1`). Acceptance criterion previews use `givenText` / `whenText` / `thenText` properties to satisfy `unicorn/no-thenable` cleanly.
- **Shared Service & Persistence (`src/services/projects.ts`, `src/services/mock/projects.ts`, `src/services/mock/project-fixtures.ts`):**
  - Operations: `listProjects`, `getProject`, `renameProject`, `archiveProject`, `restoreProject`, `deleteProject`.
  - Fixtures: Seeds the exact 8 FigCraft Dashboard projects (`6` active: `Fintrack`, `Campus Hub`, `Learnspace`, `Shoplane`, `Sprintboard`, `Booknest`; `2` archived: `Pulseboard`, `Mealcraft`) once per synthetic owner into `localStorage['specenter.mock-projects.v2']`.
  - Distinction: `initialized: true` prevents an intentionally emptied library from reseeding on reload. Corrupt JSON degrades gracefully without crashing.
- **TanStack Query Integration (`src/features/projects/hooks/use-projects.ts`):** `useProjectsQuery`, `useProjectQuery`, `useRenameProjectMutation`, `useArchiveProjectMutation`, `useRestoreProjectMutation`, `useDeleteProjectMutation` update cache and invalidate queries cleanly without duplicating project records into Zustand.

## Library Features & Source Conflict Resolutions

- **Search Scope:** Collection-scoped case-insensitive whitespace-normalized matching against `project.name` (`All projects` searches `'active'` items; `Archived` searches `'archived'` items). Desktop sidebar and Mobile inline search share `DashboardContext.searchQuery`.
- **Sorting:** Pure non-mutating sorting (`Last modified`, `Recently created`, `Name A–Z`, `Name Z–A`) with deterministic `.id` tie-breaking.
- **Archive & Undo:** `Project archived.` toast (`7000ms` finite timeout via F02 `ToastProvider` mounted in `__root.tsx`; status toasts use `5000ms`). Each `Undo` button captures its exact archived `projectId` and verifies `lifecycle === 'archived'` before restoring so sequential archives and deletions cannot mix targets or resurrect deleted records.
- **Conflict Resolution 1 — Project Action Trigger:** Replaced FigCraft's 3-dot `MoreBtn` ellipse with a compact explicit `Actions` pill + chevron (`aria-label="Actions for <name>"`) inside `ProjectActionsMenu`, keeping card proportions intact and keeping `<Link>` separated from the menu trigger (`after:inset-0` stretched link vs `z-10` menu cell).
- **Conflict Resolution 2 — Account Dropdown Appearance:** Integrated `Appearance` (`SunMoon` submenu trigger) into `AccountDropdown` reusing F02 `ThemeOptionList` (`Light` / `Dark` / `System` with accent checkmarks) rather than creating a separate theme page or store.

## Verification & Scope Status

- **Automated Checks (`pnpm format && pnpm check && pnpm build`):** Passed `tsc --noEmit`, `oxlint` (`0` warnings, `0` errors), `oxfmt --check`, `vitest run` (`15` test files / `74` tests including `tests/unit/projects-data.test.ts` and `tests/unit/dashboard-and-management.test.tsx`), and `vite build`.
- **FigCraft Integrity:** `design/figcraft/{admin,public,user}.figcraft` SHA-256 checksums verified unchanged.
- **Deferred to F11–F20 & F26:** Idea Composer / Discovery / Tech Stack / Feature Canvas / PRD Editor / AC Workspace / Task Canvas / AI Implementation (`F11`–`F17`), Account Settings (`F18`), Billing Checkout (`F19`–`F20`), and cross-browser visual QA (`F26`). Prototype guards remain client-side simulation only.

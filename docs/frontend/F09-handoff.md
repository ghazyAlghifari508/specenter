# F09 — Authentication, Mock Session & Onboarding Handoff

## Scope Delivered

- **Standalone Auth Shell (`/login`, `/register`):** Implemented outside `_public` in `src/features/auth/` (`AuthLayout`, `AuthGridArtwork`, `ProviderButton`, `AccountConflict`, `AuthPage`) reusing `BrandMark`, `src/assets/logos/google.svg`, and a theme-adaptive `currentColor` GitHub mark without password/email inputs or public marketing navigation.
- **Deterministic Mock Session & Validation:** Implemented `src/schemas/auth-onboarding.ts`, `src/services/mock/auth.ts`, `src/services/mock/onboarding.ts`, and `src/stores/mock-session.ts` (`useMockSessionStore`, `useMockSessionHydration`, `MOCK_SESSION_STORAGE_KEY = 'specenter.mock-session.v1'`).
- **3-Step Onboarding (`/onboarding`):** Implemented outside `_public` in `src/features/onboarding/` (`OnboardingLayout`, `OnboardingProgress`, `SoftwareIllustration`, `ConnectedRoleGrid`, `ExperienceScaleGrid`, `BrandTilesGrid`, `PlanningHabitRows`, `SoftwareTilesGrid`, `GoalChecklist`, steps `AboutYouStep`, `CodingWorkflowStep`, `ProjectPreferencesStep`, `OnboardingPage`).
- **Temporary Workspace Handoff Placeholder (`/app`):** Implemented minimal `src/routes/app.tsx` (`AppPlaceholderPage`) confirming mock session user, saved onboarding preferences, preserved F04 idea draft (`specenter.pending-idea`), preserved F05 selected plan intent (`specenter.selected-plan`), and `Sign out`. No F10 dashboard/workspace UI was built.

## Key Contracts & Behavior

- **Mock Auth Service (`src/services/mock/auth.ts`):** Supports `google` and `github` providers with deterministic `@example.com` fixture users (`jordan.lee@example.com`, `alex.rivera@example.com`) and injectable test outcomes: `'success'`, `'authentication-error'`, `'network-error'`, and `'account-conflict'`. No real Better Auth routes, OAuth credentials, or tokens are executed or stored client-side.
- **Session Lifecycle (`src/stores/mock-session.ts`):** Starts as `'initializing'` during SSR and pre-mount render, then hydrates from `localStorage` once on client mount to prevent hydration mismatches and premature redirects. `signOut()` removes only `specenter.mock-session.v1`, leaving theme preferences (`THEME_STORAGE_KEY`) and F04/F05 `sessionStorage` drafts untouched.
- **Redirect Safety (`sanitizeInternalRedirect`):** Allows internal paths only (`startsWith('/')`, blocking `//`, `/\`, external schemes, control characters, and `/login` / `/register` / `/onboarding` loops).
- **Onboarding Question Semantics:**
  - Step 1: Role (`Select one` radio group, 7 options) + Development experience (`Select one` radio group, 4 levels).
  - Step 2: AI coding tools (`Select multiple` checkboxes with mutual exclusivity for `None yet`) + Planning habits (`Select one` radio group, 5 options).
  - Step 3: Software types (`Select multiple` checkboxes with custom SVG/CSS illustrations + `Other`) + Planning goals (`Select multiple` checklist, 5 options).
- **Error & Skip Guarantees:** Concurrent provider clicks and duplicate onboarding saves are blocked while in flight. Save failures preserve all entered answers across steps and do not mark `onboardingStatus` as `'completed'`. Neither `Back`, per-step `Skip`, nor header `Skip onboarding` erases already-entered partial answers.

## Handoff Notes for Downstream Features

- **F10 (Workspace Dashboard):** Replace `src/routes/app.tsx` placeholder content with the authenticated workspace shell while preserving the `'initializing' -> 'unauthenticated' -> 'authenticated'` guard and `onboardingStatus` check.
- **F11 (Idea-to-Project Flow):** Consume `readPendingIdeaDraft()` (`specenter.pending-idea`) from `src/features/landing/lib/idea-draft.ts` on authenticated project initialization and call `clearPendingIdeaDraft()` once consumed.
- **F19/F20 (Billing & Upgrade Checkout):** Consume `readSelectedPlanDraft()` (`specenter.selected-plan`) from `src/features/pricing/lib/plan-selection-handoff.ts` only after explicit billing confirmation; authentication/onboarding never activates paid plans.
- **F22 (Real Better Auth Integration):** Swap `mockAuthService` and `mockOnboardingService` behind the `AuthService` and `OnboardingService` interfaces (`Route -> Feature -> Service Interface -> Implementation`), keeping client UI contracts and validation schemas intact.

## Verification Summary

- Automated tests: `tests/unit/auth-and-session.test.tsx` and `tests/unit/onboarding-and-handoff.test.tsx`
- Full checks: `pnpm format && pnpm check && pnpm build`
- `.figcraft` SHA-256 baseline verified unchanged.

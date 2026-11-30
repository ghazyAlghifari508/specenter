# F25 — Frontend Integration & Implementation Readiness Handoff

Status: F25 complete. All F01–F24 surfaces are integrated, temporary boundaries are removed, cross-feature data is canonical, and the automated quality gate passes. Comprehensive browser/visual verification remains F26.

Verified after the last edit:

| Command             | Result                            |
| ------------------- | --------------------------------- |
| `pnpm typecheck`    | Pass (`tsc --noEmit`, exit 0)     |
| `pnpm lint`         | Pass (`oxlint`, exit 0)           |
| `pnpm format:check` | Pass (`oxfmt --check`, 582 files) |
| `pnpm test`         | Pass, 50 files / 443 tests        |
| `pnpm build`        | Pass (`vite build`, exit 0)       |

Test total moved from 412 to 443: 31 new cross-feature integration tests in `tests/unit/f25-integration.test.ts`, and the five harnesses below were migrated from removed boundaries to the real feature pages.

Source coverage is in [`source-coverage.md`](./source-coverage.md). Per-frame identities remain in [`figcraft-manifest.json`](./figcraft-manifest.json) (694 frames, archives unchanged).

## 1. Route inventory (actual)

Public (`_public`):
`/`, `/pricing`, `/help`, `/help/$slug`, `/changelog`, `/contact`, `/privacy`, `/terms`, `/refund`.
Authentication/onboarding: `/login`, `/register`, `/onboarding`.
Root not-found renders the public 404 (`/admin/*` renders an admin-scoped not-found).

User (`_user`):
`/app`, `/app/archived`, `/projects/new`,
`/projects/$projectId` (stage resolver), `/projects/$projectId/discovery`, `/tech-stack`, `/features`, `/prd`, `/ac`, `/tasks` (`?view=canvas|list|kanban`), `/implement`, `/export`,
`/settings`, `/settings/account`, `/settings/billing`,
`/settings/billing/plans`, `/settings/billing/checkout`, `/settings/billing/history`, `/settings/billing/invoices/$invoiceId`, `/settings/billing/payments/$paymentId`, `/settings/billing/payment-method`.

Admin (`/admin`):
`/admin`, `/admin/users`, `/admin/users/$userId`, `/admin/subscriptions`, `/admin/subscriptions/$subscriptionId`, `/admin/transactions`, `/admin/transactions/$transactionId`, `/admin/plans`, `/admin/ai-operations`, `/admin/ai-operations/$operationId`, `/admin/system-health`, `/admin/audit-logs`.

Legacy `/billing` remains a redirect to `/settings/billing` (validated destination, no UI). `/settings` redirects to `/settings/account`.

## 2. Removed obsolete temporary boundaries

Deleted (dead or test-only placeholders; no app route used them):

| File                                                      | Former purpose             |
| --------------------------------------------------------- | -------------------------- |
| `src/features/admin/pages/admin-route-boundary.tsx`       | F22–F24 placeholder card   |
| `src/components/layout/public/route-placeholder.tsx`      | F04–F09 public placeholder |
| `src/features/billing/plan-billing-placeholder.tsx`       | F19 settings placeholder   |
| `src/features/discovery/tech-stack-handoff-page.tsx`      | F12 handoff screen         |
| `src/features/tech-stack/feature-canvas-handoff-page.tsx` | F13 handoff screen         |
| `src/features/feature-canvas/prd-handoff-page.tsx`        | F14 PRD handoff screen     |
| `src/features/prd/ac-handoff-page.tsx`                    | F15 AC handoff screen      |

`src/routes/_user/projects/$projectId.tsx` no longer re-exports a component (routes export route config only).

Test harnesses updated to render the real pages instead of the deleted boundaries:

- `review-and-resume.test.tsx`: tech-stack stage → `TechStackPage` (zero-delay mock service).
- `tech-stack-persistence-and-handoff.test.tsx`: features stage → `FeatureCanvasPage`.
- `feature-canvas-ui-and-prd.test.tsx`: PRD stage → `PrdWorkspacePage`.
- `prd-workspace-and-ac.test.tsx`: AC stage → `AcWorkspacePage`.
- `dashboard-and-management.test.tsx`: imports `ProjectWorkspaceHandoffPage` from its feature module.

## 3. Repaired navigation and stage resolution

- `ProjectWorkspaceHandoffPage` (`src/features/discovery/project-resume-router.tsx`) now resolves the canonical `project.planningStage` to the implemented page. The former "F11–F16 Project Resume Boundary" card (with a developer badge and middle-dot separators) is gone.
- A `?stage=` value may only re-open a stage at or before the project's committed stage; it can never skip ahead of upstream context.
- Missing project → honest "Project not found" state with a return to `/app`; retrieval error → truthful "Couldn't load project" with retry. No unrelated project is selected.
- Each stage page owns its own ungenerated/archived/failure state (`MissingDraftRecoveryCard`, `PrdLoadFailureCard`, `AcLoadFailureCard`, `FeatureLoadFailureState`), so the resolver never fabricates completion.
- All static and dynamic internal destinations were cross-checked against `src/routes/**`; no dead target remains.

## 4. Canonical data ownership

| Domain                                                                                                   | Canonical owner                                         | Persistence                                              |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| Session, account identity, onboarding, preferences                                                       | `useMockSessionStore` + `services/mock/account`         | `specenter.mock-session.v1`                              |
| Appearance                                                                                               | `lib/theme` (`ThemeProvider`)                           | `specenter.theme`                                        |
| Pending landing idea                                                                                     | `features/landing/lib/idea-draft`                       | sessionStorage `specenter.pending-idea`                  |
| Pricing intent                                                                                           | `features/pricing/lib/plan-selection-handoff`           | sessionStorage `specenter.selected-plan`                 |
| Checkout intent                                                                                          | `features/billing/domain/checkout-intent`               | sessionStorage `specenter.checkout-intent.v1`            |
| Project + every planning artifact (idea, discovery, tech stack, feature canvas, PRD, AC, tasks, reviews) | `services/mock/projects` (one `ProjectRecord`)          | `specenter.mock-projects.v2`, owner-keyed envelope       |
| Billing, usage, payments, invoices                                                                       | `services/mock/billing` + `services/mock/billing-store` | `specenter.mock-account-subscriptions.v1`, account-keyed |
| Administrative repository, restrictions, overrides, account events                                       | `services/mock/admin` + `admin-store`                   | `specenter.mock-admin.v1`                                |
| Simulated CLI connection                                                                                 | `features/project-handoff/domain/cli-connection`        | `specenter.mock-cli-connection.v1`                       |
| Export preference                                                                                        | `features/project-export/domain/export-preference`      | `specenter.export-preference.v1`                         |

Read models: TanStack Query with identity-scoped keys — `['projects', ownerId, 'library'|'detail', projectId]`, `['billing', accountId, …]`, `['admin', …]` including `adminAccountId`, `[admin-restriction, accountId]`. Mutations use targeted cache updates; no global invalidate-everything.

Derived/transient state stays local: editor drafts, canvas selection, search/filter UI, dialog open state, pending proposals (never committed content).

## 5. Session and account boundaries

- One session identity; no per-feature login flags. `resetForTests`/hydrate/sign-out are the only transitions.
- Logout clears only the session record; project/billing/admin records remain account-scoped, not wiped.
- Profile updates reject stale revisions and in-flight duplicates; they do not alter account identity.
- Pending idea/pricing intent survive authentication and onboarding, and are cleared only by explicit planning or checkout consumption.
- Administrative access is resolved by explicit fixture identity (`resolveMockAdminAccess`); a display name, plan, profile field, or query parameter cannot grant it.
- Restricted synthetic accounts resolve through `readStoredAccountRestriction` (suspended with `endsAt`, banned indefinitely); expired suspensions no longer restrict.
- In-flight async results check the originating account/revision before writing.

## 6. Project lifecycle and planning pipeline

- Every entry point (library, archived, dashboard, resume) reaches the same project record family; `createDraftProject` with an existing `projectId` updates that project instead of duplicating.
- The Idea Composer creates a draft only on explicit **Start planning**; the pending landing idea is consumed then.
- Resume restores the committed stage and artifacts. PRD seeding is one-time: `initializePrdWorkspaceFromProject` returns `seededNow: true` once and `false` on resume (`tests/unit/f25-integration.test.ts`, group B).
- Revision chain: discovery `disc_*` → stack `stack_*` → hierarchy `hierarchyRevision` → PRD document revision/upstream context → AC source revision → task plan revision. Each artifact records the upstream revisions it consumed.
- Semantically meaningful hierarchy edits change `computeHierarchyRevision`; layout/position data does not (asserted).
- Upstream changes mark downstream review state without deleting artifacts or resetting execution status.

## 7. Artifact, task, and AI consistency

- One task collection: Canvas, List, and Kanban are projections of `TaskWorkspaceState.tasks`; no competing arrays.
- Dependency changes validate self/duplicate/cycle and reconcile deletions; Dagre layout is presentation-only.
- CLI progress applies only for the matching project, unprocessed event id, and newer sequence. Duplicate, obsolete, and cross-project events are ignored (asserted).
- Review state is separate from execution status: `Done` stays `Done` when requirements change; acknowledgement clears review only (asserted).
- AI proposals live in workspace state until explicit Apply; stored committed content is untouched by proposal generation; stale proposals are invalidated against the base revision.
- Version history snapshots are committed content only; restore creates a new current transition and keeps history.
- Implementation handoff derives from the current project + task plan; the prompt uses the actual project name (no hardcoded Fintrack) (asserted).

## 8. Billing and usage

- Single account-scoped billing record. Usage allocation is monthly-first, extra usage only for eligible active paid accounts, no rollover, no auto top-up. `allocateUsage` monthly-first behaviour and non-eligible rejection are asserted.
- `commitUsage` is operation-idempotent; a duplicate operation id does not double-charge; an unsupported request throws without partial consumption (asserted).
- Checkout intent does not activate entitlement; payment confirmation and fulfillment are separate; repeated fulfillment is idempotent; extra-usage purchase grants quantity once and keeps the plan (asserted).
- Transaction and invoice snapshots are immutable records; pending payments have no invoice; deletion notice derives from the actual subscription state.
- Contextual usage-limit dialog connects AI workflows to the shared recovery actions; manual editing/export never consume usage.

## 9. Administrative integration and audit events

- One admin shell, one access boundary, one synthetic repository, shared cursor/numbered pagination, sensitive confirmations, and feedback primitives.
- Overview "Needs attention" drill-downs use validated filter intents: pending payments → `/admin/transactions?status=pending`, failed generations → `/admin/ai-operations?status=failed`, CLI sync → `/admin/system-health?issue=cli-sync`, ending subscriptions → `/admin/subscriptions?filter=ending` (asserted).
- Attention counts derive from current synthetic state; resolved failed generations are excluded.
- Users/Subscriptions/Transactions/Operations resolve the same account and subscription identities; grants create no customer payment; restrictions preserve financial history; usage correction targets the canonical monthly usage record; activation retry reuses the original purchase and creates no new payment (asserted).
- **Audit-event integration (fixed in F25):** administrative account events are the canonical record. Audit Logs now project the same persisted `AdminAccountEvent` rows with identical ids, instead of showing only unrelated fixtures. New administrator events are recorded for payment verification, activation recovery, operation retry, usage review, and plan/package configuration. The Audit Logs action and administrator filters were extended accordingly. Re-opening the page does not create entries.
- Local admin storage is not tamper-resistant production audit infrastructure.

## 10. Shared components, appearance, and ZERO DOTS

- Reused the existing UI primitives (`src/components/ui/*`) and layout shells; no competing buttons/dialogs/tables were introduced.
- One appearance mechanism (Light/Dark/System) with a pre-hydration script, `ThemeProvider`, and route-independent persistence; no feature-level theme exists.
- Theme changes do not touch session or project records (asserted).
- ZERO DOTS pass: decorative middle-dot separators and the project-preview bullet glyph were replaced with em dashes/commas/plain labels across pricing, tasks, tech-stack fixtures, landing artwork, and previews. Functional marks (radio, graph handles, data marks) were preserved. No status dots, three-dot loaders, ellipsis menus, or dot pagination exist in `src`.

## 11. Persistence, schema, SSR

- Storage is validated with Zod; malformed records are dropped/scoped-recovered rather than clearing all storage. A malformed session record clears only the session key (asserted).
- Fixture seeding is idempotent: repeated library reads do not duplicate records (asserted).
- Owner isolation: each account reads only its own project library (asserted).
- No second storage technology; no production migrations. Earlier blobs remain readable (versioned schemas with defaults).
- Browser APIs (storage, matchMedia, clipboard, download, canvas measurement) are guarded by `typeof window`/lazy boundaries; no process-global session store; per-request QueryClient isolation preserved.

## 12. Genuine defects fixed in F25

1. Dead/obsolete temporary boundaries remained in the tree (7 files) — removed.
2. `/projects/$projectId` fallback exposed a developer "resume boundary" card and could show raw ids/stages; it now resolves real stages with honest not-found/error states.
3. Route modules re-exported components; removed.
4. Four test harnesses asserted obsolete boundary text instead of the real feature — migrated to real pages.
5. Audit Logs ignored actual administrative actions; now share event identities with Account History, and previously unrecorded admin actions produce canonical events.
6. ZERO DOTS violations in visible product copy — corrected.
7. Decorative bullet glyph in the library preview card — removed.

## 13. Intentional prototype behaviour (not defects)

- Google/GitHub OAuth, AI generation, Midtrans payment, CLI authorization/synchronization, administrative monitoring, and audit storage are simulated.
- All local persistence is browser-local and not tamper-resistant.
- Frontend guards are UX boundaries, not production authorization.

## 14. Unresolved commercial/legal policy (preserved)

Prices, allowance quantities, annual discount, currency, project limits, AI operation rates, tax, proration, refunds, renewal rules, extra-usage expiry, post-expiration financial treatment, and legal retention/governing-law/company/contact details remain provisional. Admin catalog publication is synthetic and is not public commercial approval.

## 15. Deferred production functionality

Real authentication/authorization, Postgres/Drizzle migrations, 9Router/AI requests and metering, Midtrans/payment webhooks and recurring billing, real CLI execution/tokens, background jobs, infrastructure monitoring, production audit infrastructure, and deployment.

No genuine blockers.

## 16. F26 browser QA inventory (not yet executed)

| Workflow                      | Route / component                                    | Key source frames                             |
| ----------------------------- | ---------------------------------------------------- | --------------------------------------------- |
| Public navigation/footer      | `PublicLayout`                                       | public 23223 (nav), 22047 (404)               |
| Landing → idea handoff        | `/`, `/projects/new`                                 | public 764; user 28681                        |
| Pricing intent                | `/pricing` → `/settings/billing/plans`               | public 763                                    |
| Auth + onboarding             | `/login`, `/register`, `/onboarding`                 | public 23932, 24711                           |
| Project lifecycle             | `/app`, `/app/archived`, `/projects/$id`             | user 26863, 30568                             |
| Planning pipeline             | discovery → tech-stack → features → prd → ac → tasks | user 28681, 30858, 32930, 37616, 39056, 43089 |
| Canvas interactions           | `/projects/$id/features`                             | user 32930                                    |
| AI assistant / diff / history | PRD & AC panels                                      | user 37616, 39056                             |
| Task Canvas/List/Kanban       | `/projects/$id/tasks?view=…`                         | user 43089                                    |
| Implementation handoff        | `/projects/$id/implement`                            | user 44436, 45085                             |
| Export                        | `/projects/$id/export`                               | user 45120–45312                              |
| Account settings              | `/settings/account`                                  | user 45531, 46133                             |
| Plan & billing                | `/settings/billing`                                  | user 46460                                    |
| Checkout/payment recovery     | `/settings/billing/checkout`, `/payments/$id`        | user 46460                                    |
| Invoices                      | `/settings/billing/invoices/$id`                     | user 46460                                    |
| Admin access                  | `/admin` denied/allowed                              | admin 47473, 47597                            |
| Admin management              | users/subscriptions/transactions/plans               | admin 49188–49190                             |
| Operations/health             | ai-operations, system-health, audit-logs             | admin 49191, 49192                            |
| Responsive + Light/Dark       | all routes                                           | manifest theme/viewport fields                |
| Keyboard/a11y                 | dialogs, menus, canvas alternatives                  | feature-specific frames                       |

Reproduction fixtures: `createSourceProjectFixtures` (Fintrack, Campus Hub, Learnspace, Shoplane, Sprintboard, Booknest, Pulseboard, Mealcraft), `createAdminDataset`, `createBillingFixture` scenarios (`free`, `pro-active`, `pro-ending`, `pro-usage-unavailable`, …), `seedMockProjectLibrary`, `seedMockSession` helpers used across tests. Demo admin identity: `mock-user-google-01` (configurable via `VITE_MOCK_ADMIN_ACCOUNT_IDS`).

No browser evidence is claimed in F25.

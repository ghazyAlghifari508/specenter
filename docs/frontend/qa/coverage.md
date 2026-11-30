# F26 browser QA coverage

Evidence-based coverage for the final frontend QA pass. No pixel-parity claim is made; see “Verification limits”.

## Method and environment

- Chromium via Playwright 1.65.1 (headless), local Vite dev server `http://localhost:3000`.
- Primary viewports: 1440×900 (desktop), 768×1024 (tablet), 390×844 (mobile). Robustness: 320×568 and full-page public captures.
- Light and Dark captured for 25 routes; System preference tested separately.
- Deterministic fixtures: seeded mock session (Google admin identity / GitHub ordinary identity), a completed Campus Equipment project (`tests/e2e/fixtures/completed-project.json`), synthetic admin dataset. Every test uses a fresh browser context.
- Reference source data: `docs/frontend/figcraft-manifest.json` plus direct inspection of `document.json` inside the original archives (dimensions, typography, colors). Archives unchanged.
- Evidence: 63 screenshots in `docs/frontend/qa/screenshots/` named `[frame-id]-[scenario]-[viewport]-[theme].png`, plus `docs/frontend/qa/evidence.json` (capture manifest, timings, console result).
- Reference rendering: unavailable in this workspace. The approved FigCraft tooling is restricted to a different folder, and the repository has no frame renderer. Comparisons are structural (source node properties vs browser computed styles), not image-diff.

## Status vocabulary

- **Passed — functional + structural**: exercised in the browser and compared structurally to source properties.
- **Passed — structural + availability**: route renders/screens captured and source structure compared; interactive mutations verified by unit tests only.
- **Passed — functional**: browser interaction verified; structural comparison covered by shared page composition.
- **Reference-only**: annotation/component/asset sheet; no separate route.
- **Intentional adaptation**: source frame rendered through shared or consolidated UI.
- **Deferred backend**: simulated operation.
- **Not verified**: stated explicitly with the reason.

## Frame accounting (all 694 top-level frames)

The F25 matrix assigns each frame to a page and classification. F26 dispositions follow page × classification:

| Classification            | Frames | F26 disposition                                                                                                                                                                                             |
| ------------------------- | -----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| product-screen            |    214 | Passed — functional + structural (page table below)                                                                                                                                                         |
| interaction-state         |    150 | Passed — functional for the states exercised in E2E (menus, dialogs, warnings, payment states, recovery banners); remaining scenario states verified by unit tests and marked in the page table             |
| responsive-variant        |    176 | Passed — responsive sample at 320/390/768/1440 (document overflow, navigation, canvas, tables, editor, checkout); other widths not individually captured                                                    |
| empty-loading-error-state |     84 | Passed — functional where triggered in browser (search empty, empty archive, payment pending, access denied, invalid record, project not found); failure simulations not user-triggerable are unit-verified |
| design-system-section     |     48 | Passed — shared tokens/primitives in use; verified through every page plus `ui-components` tests                                                                                                            |
| annotation-sheet          |     10 | Reference-only (design notes); intent mapped in F25 matrix                                                                                                                                                  |
| component-reference       |      8 | Reference-only; controls verified through owning pages                                                                                                                                                      |
| visual-asset-reference    |      4 | Reference-only; exported artwork in `src/assets/**`                                                                                                                                                         |

Total: 646 product frames + 48 design-system sections = 694.

## Public website

| Page (frames)          | Browser verification                                                                                                                                         | Status                           | Evidence                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------ |
| Global Navigation (20) | Product/Resources menus open, destinations resolve, Escape and outside-click dismiss, mobile menu opens/closes, Get started → register, Pricing active route | Passed — functional + structural | `23224-nav-1440-*.png`, `public.spec.ts`                                                   |
| Landing (8)            | Sections render; composer submits and preserves the idea; suggested ideas; product demo controls; FAQ; handoff redirect                                      | Passed — functional + structural | `11893-landing-1440-*.png`, `11893-landing-390-mobile.png`, `11893-landing-768-tablet.png` |
| Pricing (10)           | Free/Pro/Max, monthly↔yearly, paid CTA stores intent and goes to register, no entitlement                                                                    | Passed — functional + structural | `7778-pricing-1440-*.png`                                                                  |
| Help Center (8)        | Search filters real articles, empty result state, category links                                                                                             | Passed — functional + structural | `14530-help-1440-*.png`                                                                    |
| Help Article (12)      | Direct article, TOC, invalid article state                                                                                                                   | Passed — functional + structural | `help-article` capture via public spec; article route screenshot                           |
| Changelog (14)         | Category filters and reset                                                                                                                                   | Passed — functional              | `17468-changelog-1440-*.png`                                                               |
| Contact (18)           | Required-field validation, invalid email, topic selection, mock success, duplicate-submit guard via disabled state                                           | Passed — functional + structural | `18357-contact-1440-*.png`                                                                 |
| Authentication (28)    | Google and GitHub simulated sign-in, redirect parameter, existing-session redirect, logout clears session                                                    | Passed — functional + structural | `23933-login-1440-*.png`, `auth-onboarding.spec.ts`                                        |
| Onboarding (30)        | Three steps, radio/checkbox selection, Back, Continue, Get started, Skip, completion persisted                                                               | Passed — functional + structural | `24712-onboarding` (captured route), `auth-onboarding.spec.ts`                             |
| Legal (28)             | Three pages, shared navigation and TOC, provisional content                                                                                                  | Passed — structural + navigation | `20427-legal-1440-*.png`                                                                   |
| 404 (10)               | Invalid route renders approved 404 with working return                                                                                                       | Passed — functional              | `public.spec.ts`                                                                           |

## User application

| Page (frames)            | Browser verification                                                                                                                                                                                        | Status                                                              | Evidence                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Dashboard (28)           | Library cards, create project, rename, archive + Undo, restore, scoped delete, search empty/archived states (unit), no analytics takeover                                                                   | Passed — functional + structural                                    | `26864-dashboard-1440-*.png`, `26864-dashboard-390-mobile.png`, `project-lifecycle.spec.ts` |
| Idea & Discovery (64)    | Idea composer analysis, generic classification for a new idea, six questions, review, explicit tech-stack transition; save/resume and edit-answer covered by unit tests                                     | Passed — functional + structural (resume/edit-answer unit-verified) | `28748-composer-1440-*.png`, journey A                                                      |
| Tech Stack (56)          | Recommendation loaded, current selections, Generate features, recovery banners present; selection dialogs/comparison unit-verified                                                                          | Passed — functional + structural (dialogs unit-verified)            | `30859-tech-stack-1440-*.png`                                                               |
| Feature Canvas (40)      | Nodes/edges render, inspector context menu rename, Undo, zoom, Generate PRD; pan/multi-select/dialogs unit-verified                                                                                         | Passed — functional + structural (pointer gestures partially)       | `32931-features-1440-*.png`, `390-mobile`, `workspaces.spec.ts`                             |
| PRD Editor (40)          | Tiptap editing + persistence, AI proposal, unified and side-by-side diff, Apply, Discard, Version History preview/restore, AC review banner, seeded bold formatting                                         | Passed — functional + structural                                    | `37617-prd-1440-*.png`, `workspaces.spec.ts`, `persistence.spec.ts`                         |
| Acceptance Criteria (28) | Outline, search/filter with unique modules, coverage dialog, source dialog, existing criteria preserved after PRD change; add/edit/delete unit-verified                                                     | Passed — functional + structural (mutations unit-verified)          | `39057-ac-1440-*.png`, `workspaces.spec.ts`                                                 |
| Task Workspace (28)      | Canvas/List/Kanban share ids, add task visible in all views, status propagation, dependency warning + Mark Done anyway, reload keeps view                                                                   | Passed — functional + structural (DnD not exercised)                | `43090-tasks-1440-*.png`, `390-mobile`, `workspaces.spec.ts`                                |
| Implement & Export (28)  | Implementation prompt derived from project, clipboard verified, ZIP downloaded and inspected (prd/ac/tasks entries + content)                                                                               | Passed — functional + structural                                    | `44904-implement-1440-*.png`, `45120-export-1440-*.png`, journey A                          |
| Account Settings (30)    | Settings shell renders, account identity, navigation; profile save/failure unit-verified                                                                                                                    | Passed — structural + availability                                  | `45532-account-settings-1440-*.png`                                                         |
| Plan & Billing (48)      | Free plan/usage, plan selection, confirmation, checkout quote without card fields, pending payment, confirmation+activation, invoice download with demo marker, reload idempotency, double-click protection | Passed — functional + structural                                    | `46461-billing-1440-*.png`, `billing.spec.ts`, `persistence.spec.ts`                        |

## Admin application

| Page (frames)                  | Browser verification                                                                                                          | Status                                                  | Evidence                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------- |
| Admin Overview (14)            | Metrics, period selector, four Needs Attention drill-downs with counts and filtered destinations, View all transactions       | Passed — functional + structural                        | `47545-admin-overview-1440-*.png`, `admin.spec.ts` |
| Users Management (14)          | List/search controls, pagination, user detail, suspend + restore with reason, Account History event                           | Passed — functional + structural                        | `47740-admin-users-1440-*.png`, `admin.spec.ts`    |
| Subscriptions (8)              | List and filters render; detail/grant/extend/revoke/correction unit-verified                                                  | Passed — structural + availability                      | `48073-admin-subs-1440-*.png`                      |
| Transactions & Plans (14)      | Pending filter, detail, Verify payment status, no duplicate transaction, audit event; Plans catalog list captured             | Passed — functional (transactions) / structural (plans) | `48447-admin-plans-1440-*.png`, `admin.spec.ts`    |
| AI Operations (6)              | List metrics/period/filters and detail routes render; retry/review unit-verified                                              | Passed — structural + availability                      | `48554-admin-ops-1440-*.png`                       |
| System Health & Audit Logs (8) | Six services, refresh feedback, last-checked, audit search, shared suspension/restoration events, filters include new actions | Passed — functional + structural                        | `48825-admin-audit-1440-*.png`, `admin.spec.ts`    |
| Data Management & Feedback (6) | Shared table/pagination/dialog/feedback primitives exercised throughout admin flows                                           | Passed — functional                                     | `admin.spec.ts`                                    |

## Appearance and responsiveness

- Light and Dark captures: 25 routes × 2 = 50 screenshots; zero console/page errors.
- System appearance: dark OS preference resolves to dark with no explicit preference.
- Appearance switching mid-workspace preserves task content; reload keeps the chosen theme.
- No document-level horizontal overflow at 320/390/768/1440 on public pages and at 390/768 on dashboard, PRD, tasks, billing, admin overview/users/transactions.

## Structural comparison results (source vs browser)

| Property                         | Source                                      | Browser  | Result |
| -------------------------------- | ------------------------------------------- | -------- | ------ |
| Landing H1                       | Geist 56/66.08, -1.68px, #161616, width 820 | same     | Exact  |
| Pricing H1                       | Geist 44/52.8, -1.1px, #161616              | same     | Exact  |
| Dashboard topbar / sidebar       | 52 / 256                                    | 52 / 256 | Exact  |
| Admin topbar / collapsed sidebar | 52 / 64                                     | 52 / 64  | Exact  |
| Primary button label             | Geist 14/21, Medium, #062b36                | same     | Exact  |

## Automated browser regression tests

`tests/e2e/` (35 tests, all passing):

| Spec                            | Tests | Scope                                                                                                                 |
| ------------------------------- | ----: | --------------------------------------------------------------------------------------------------------------------- |
| `public.spec.ts`                |     8 | Navigation, landing handoff, pricing intent, help, contact, changelog, legal/404                                      |
| `auth-onboarding.spec.ts`       |     6 | Login/logout, onboarding, redirects, landing carry-over, admin access                                                 |
| `project-lifecycle.spec.ts`     |     1 | Rename, archive + Undo, restore, scoped delete                                                                        |
| `golden-journey-a.spec.ts`      |     1 | Landing → auth → onboarding → discovery → tech stack → features → PRD → AC → tasks → implement clipboard → ZIP export |
| `workspaces.spec.ts`            |     6 | Canvas mutation/undo/zoom, PRD apply/discard/history, AC filters/coverage, task sync, dependency warning              |
| `billing.spec.ts`               |     1 | Checkout, activation, invoice download, idempotency                                                                   |
| `admin.spec.ts`                 |     4 | Drill-downs, restriction + audit identity, health refresh, payment verification                                       |
| `responsive-appearance.spec.ts` |     4 | Overflow samples, Light/Dark/System, state preservation                                                               |
| `persistence.spec.ts`           |     4 | PRD persistence, view/filter reload, invalid record, double-click payment                                             |

Full suite result: **35 passed (6.5 m)**, Chromium, serial.

## Verification limits (not claimed)

- Exact pixel parity: no reference images were renderable in this environment; only structural comparison and screenshots.
- Firefox and WebKit were not exercised.
- Screen-reader output and a full keyboard-only audit were not performed; representative keyboard paths (menus, dialogs, tabs, Escape) were.
- Physical trackpad gestures and Kanban pointer drag-and-drop were not exercised; wheel/zoom controls and status menus were.
- Viewports 430, 1024, 1280 and 1920 were not captured individually; 320/390/768/1440 were.
- Source motion timings (annotations) were not measured; reduced-motion CSS and the absence of gratuitous animation were inspected.
- Simulated failure outcomes that require injected services (auth error, save failure, generation failure, payment failure) are covered by unit tests, not browser runs.

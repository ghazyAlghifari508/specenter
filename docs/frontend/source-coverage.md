# Specenter source coverage — F25

Status: integration audit complete. Automated verification passes; pixel/device parity is F26 work.
Per-frame identifiers live in [`figcraft-manifest.json`](./figcraft-manifest.json) (31 pages, 694 top-level frames, 48 design-system sections). This file does not duplicate every frame id; it accounts for every page and every frame classification, then names the implemented route or component.

## Archive integrity

| Archive                           |  Pages | Top-level frames | Design-system sections | SHA-256                                                            |
| --------------------------------- | -----: | ---------------: | ---------------------: | ------------------------------------------------------------------ |
| `design/figcraft/public.figcraft` |     12 |              195 |                      9 | `F87CD3B980394EF21F94300E4F454F6B509EB084AFE36F090C42FABB0E0FB08A` |
| `design/figcraft/user.figcraft`   |     11 |              409 |                     19 | `97B507CC01EC1F8493EE54FE392793346EAA76F4117E58CD2943667C174F79D8` |
| `design/figcraft/admin.figcraft`  |      8 |               90 |                     20 | `5A346971BA980DDD5EE938D12E8D1E6C8D63E5A409F67F0670646E2581150F0E` |
| **Total**                         | **31** |          **694** |                 **48** | Unchanged (verified by `tests/unit/figcraft-manifest.test.ts`)     |

Product frames: 646 (public 186, user 390, admin 70). Light 323 / Dark 323 / shared design-system 48.

## Status vocabulary

`Implemented` — route or component exists and is covered by automated checks.
`Implemented, browser-unverified` — implemented and unit/domain-verified; visual or pointer behaviour needs F26.
`Intentional adaptation` — source frame deliberately rendered differently (ZERO DOTS, responsive consolidation, copy adaptation).
`Reference-only` — annotation, visual-asset, or component-reference sheet; no product route is created from it.
`Deferred backend` — simulated by design; no real provider.
`Unresolved policy` — provisional commercial/legal value preserved.

## Frame classification accounting

Every manifest frame belongs to exactly one classification. Each classification maps to an implementation artefact, never to a standalone route:

| Classification            | Frames | Accounted for by                                                                                    |
| ------------------------- | -----: | --------------------------------------------------------------------------------------------------- |
| product-screen            |    214 | The route/component in the page table below                                                         |
| interaction-state         |    150 | Existing dialogs, banners, inline states, and recovery cards of the owning feature                  |
| responsive-variant        |    176 | Responsive classes on the owning page; desktop/tablet/mobile verification is F26                    |
| empty-loading-error-state |     84 | Feature-specific loading skeletons, empty states, unavailable/failure cards (no generic error wall) |
| design-system-section     |     48 | `src/styles/tokens.css`, `src/components/ui/*`, `src/components/shared/*` (F02)                     |
| annotation-sheet          |     10 | Reference-only design notes; no product route                                                       |
| component-reference       |      8 | Reference-only section/control inventory; rendered by the owning feature                            |
| visual-asset-reference    |      4 | `src/assets/**` exported artwork (F02–F08)                                                          |

## Public archive

| Page (id)                      | Frames | Owning task | Implementation                                                                                 | Status                                               |
| ------------------------------ | -----: | ----------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 00 · Design System (1)         |      9 | F02         | `src/styles/tokens.css`, `src/components/ui/*`                                                 | Implemented                                          |
| 01 · Global Navigation (23223) |     20 | F03         | `src/components/layout/public/public-navbar.tsx`, `mobile-navigation.tsx`, `public-footer.tsx` | Implemented, browser-unverified                      |
| 02 · Landing (764)             |      8 | F04         | `/` → `src/features/landing/landing-page.tsx`                                                  | Implemented, browser-unverified                      |
| 03 · Pricing (763)             |     10 | F05         | `/pricing` → `src/features/pricing/pricing-page.tsx`                                           | Implemented, browser-unverified                      |
| 04 · Help Center (14529)       |      8 | F06         | `/help` → `src/features/help/help-center-page.tsx`                                             | Implemented, browser-unverified                      |
| 05 · Help Article (15384)      |     12 | F06         | `/help/$slug` → `help-article-page.tsx`                                                        | Implemented, browser-unverified                      |
| 06 · Changelog (17467)         |     14 | F07         | `/changelog` → `src/features/changelog/changelog-page.tsx`                                     | Implemented, browser-unverified                      |
| 07 · Contact (18356)           |     18 | F07         | `/contact` → `src/features/contact/contact-page.tsx`                                           | Implemented, browser-unverified (mock submission)    |
| 08 · Authentication (23932)    |     28 | F09         | `/login`, `/register` → `src/features/auth/auth-page.tsx`                                      | Implemented, browser-unverified (simulated OAuth)    |
| 09 · Onboarding (24711)        |     30 | F09         | `/onboarding` → `src/features/onboarding/*`                                                    | Implemented, browser-unverified                      |
| 10 · Legal (20426)             |     28 | F08         | `/privacy`, `/terms`, `/refund` → `src/features/legal/*`                                       | Implemented; content provisional (unresolved policy) |
| 11 · 404 Page (22047)          |     10 | F08         | `PublicNotFound` + root not-found                                                              | Implemented                                          |

## User archive

| Page (id)                        | Frames | Owning task | Implementation                                                                                                           | Status                                              |
| -------------------------------- | -----: | ----------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| 00 · Design System (1)           |     19 | F02–F20     | `src/components/ui/*`, `src/components/layout/{user,settings,main-workspace,pre-workspace,project-handoff}/*`            | Implemented                                         |
| 01 · Dashboard (26863)           |     28 | F10         | `/app`, `/app/archived` → `src/features/projects/*`                                                                      | Implemented, browser-unverified                     |
| 02 · Idea & Discovery (28681)    |     64 | F11         | `/projects/new`, `/projects/$projectId/discovery` → `src/features/discovery/*`                                           | Implemented, browser-unverified                     |
| 03 · Tech Stack (30858)          |     56 | F12         | `/projects/$projectId/tech-stack` → `src/features/tech-stack/tech-stack-page.tsx`                                        | Implemented, browser-unverified                     |
| 04 · Feature Canvas (32930)      |     40 | F13         | `/projects/$projectId/features` → `src/features/feature-canvas/*`                                                        | Implemented, browser-unverified                     |
| 05 · PRD Editor (37616)          |     40 | F14         | `/projects/$projectId/prd` → `src/features/prd/*`                                                                        | Implemented, browser-unverified                     |
| 06 · Acceptance Criteria (39056) |     28 | F15         | `/projects/$projectId/ac` → `src/features/ac/*`                                                                          | Implemented, browser-unverified                     |
| 07 · Task Workspace (43089)      |     28 | F16         | `/projects/$projectId/tasks` (`?view=canvas\|list\|kanban`) → `src/features/tasks/*`                                     | Implemented, browser-unverified                     |
| 08 · Implement & Export (44903)  |     28 | F17         | `/projects/$projectId/implement`, `/projects/$projectId/export`                                                          | Implemented, browser-unverified (simulated CLI)     |
| 09 · Account Settings (45531)    |     30 | F18         | `/settings/account` → `src/features/account-settings/*`                                                                  | Implemented, browser-unverified                     |
| 10 · Plan & Billing (46460)      |     48 | F19–F20     | `/settings/billing`, `/settings/billing/{plans,checkout,history,invoices/$invoiceId,payments/$paymentId,payment-method}` | Implemented, browser-unverified (simulated payment) |

## Admin archive

| Page (id)                               | Frames | Owning task  | Implementation                                                             | Status                          |
| --------------------------------------- | -----: | ------------ | -------------------------------------------------------------------------- | ------------------------------- |
| 00 · Design System (1)                  |     20 | F02, F21–F24 | `src/features/admin/shared/*`, `shell/*`                                   | Implemented                     |
| 01 · Admin Overview (47473)             |     14 | F21          | `/admin` → `src/features/admin/overview/*`                                 | Implemented, browser-unverified |
| 02 · Users Management (49188)           |     14 | F22          | `/admin/users`, `/admin/users/$userId` → `src/features/admin/users/*`      | Implemented, browser-unverified |
| 03 · Subscriptions (49189)              |      8 | F22          | `/admin/subscriptions`, `/admin/subscriptions/$subscriptionId`             | Implemented, browser-unverified |
| 04 · Transactions & Plans (49190)       |     14 | F23          | `/admin/transactions(/$transactionId)`, `/admin/plans`                     | Implemented, browser-unverified |
| 05 · AI Operations (49191)              |      6 | F24          | `/admin/ai-operations`, `/admin/ai-operations/$operationId`                | Implemented, browser-unverified |
| 06 · System Health & Audit Logs (49192) |      8 | F24          | `/admin/system-health`, `/admin/audit-logs`                                | Implemented, browser-unverified |
| 07 · Data Management & Feedback (49193) |      6 | F21–F24      | Shared tables, pagination, sensitive confirmation, feedback banners/toasts | Implemented                     |

## Reference-only sheets (no product route)

- Public `annotation-sheet` frames (Landing, Pricing, Help Article, Contact, Legal) document interaction intent.
- Public `component-reference` / `visual-asset-reference` frames back the exported artwork and shared controls used above.
- User `empty-loading-error-state` frames map to the feature recovery components (`MissingDraftRecoveryCard`, `FeatureLoadFailureState`, `PrdLoadFailureCard`, `AcLoadFailureState`, billing `data-unavailable`, admin `data-unavailable`).
- Admin `interaction-state` frames map to detail dialogs, sensitive confirmations, and feedback banners already implemented in F21–F24.

## Frames not treated as separate routes

Responsive frames, interaction states, dialogs, recovery states, motion annotations, and design notes are implemented as component variants of their owning page. No page in this matrix was created solely to satisfy a frame count.

## ZERO DOTS adaptation

Source middle-dot separators and decorative bullet glyphs were replaced with em dashes, commas, or plain labels across pricing, tasks, tech-stack fixtures, landing artwork, and project previews (F25). Functional marks (radio controls, graph handles, data marks) were preserved. Details in [`F25-handoff.md`](./F25-handoff.md).

## F26 verification update

F26 executed the browser QA pass. The earlier “Implemented, browser-unverified” labels are superseded by the dispositions in [`qa/coverage.md`](./qa/coverage.md).

| Surface                           | Frames | F26 disposition                                                                                                                   |
| --------------------------------- | -----: | --------------------------------------------------------------------------------------------------------------------------------- |
| Public website (11 pages)         |    186 | Passed — functional + structural (Navigation, Landing, Pricing, Help, Auth, Onboarding, Legal, 404); Changelog/Contact functional |
| User application (10 pages)       |    390 | Passed — functional + structural; Account Settings structural + availability; some dialogs/mutations unit-verified                |
| Admin application (7 pages)       |     70 | Passed — functional (Overview, Users, Transactions, System Health, Audit Logs) + structural (Subscriptions, Plans, AI Operations) |
| Design-system sections            |     48 | Passed — shared tokens/primitives verified through pages and component tests                                                      |
| Annotation/component/asset sheets |     22 | Reference-only; intent mapped to owning pages                                                                                     |

Statuses used in F26: `Passed — functional + structural`, `Passed — structural + availability`, `Passed — functional`, `Reference-only`, `Intentional adaptation`, `Deferred backend`, `Not verified` (with reason). Evidence and per-page tables: `docs/frontend/qa/coverage.md`; defect register: `docs/frontend/qa/defects.md`; performance: `docs/frontend/qa/performance.md`; final readiness: [`F26-handoff.md`](./F26-handoff.md).

Reference rendering was unavailable (design tooling restricted to another workspace folder; no repository renderer), so visual verification is structural against source node properties plus browser screenshots — not pixel parity. Archives remain unchanged.

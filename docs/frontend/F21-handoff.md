# F21 — Admin Shell, Access Prototype, Overview & Shared Administrative Components

Status: implemented frontend prototype. Typecheck, lint, format, unit/UI tests, and production build pass. Browser/device QA remains F26. All administrative access, platform metrics, and operational records are simulated; no backend authorization, analytics, payment, AI, or infrastructure API exists.

## Admin route hierarchy

| Route                                  | Implementation                                         |
| -------------------------------------- | ------------------------------------------------------ |
| `/admin`                               | `AdminOverviewPage` inside `AdminShell`                |
| `/admin/users`                         | F22 boundary                                           |
| `/admin/users/$userId`                 | F22 boundary (same access policy)                      |
| `/admin/subscriptions`                 | F22 boundary; validated `filter=ending`                |
| `/admin/subscriptions/$subscriptionId` | F22 boundary                                           |
| `/admin/transactions`                  | F23 boundary; validated `status` (`pending`…`expired`) |
| `/admin/transactions/$transactionId`   | F23 boundary                                           |
| `/admin/plans`                         | F23 boundary (Extra Usage Packages belong here)        |
| `/admin/ai-operations`                 | F24 boundary; validated `status=failed`                |
| `/admin/ai-operations/$operationId`    | F24 boundary                                           |
| `/admin/system-health`                 | F24 boundary; validated `issue=cli-sync`               |
| `/admin/audit-logs`                    | F24 boundary                                           |

- `src/routes/admin.tsx` is the admin layout route: `AdminAccessBoundary` → `AdminShell` → `Outlet`. It is a sibling of the Public and User layouts, not nested in `_user` or `_dashboard`.
- `src/routes/admin/index.tsx` resolves Admin Overview. Public navbar/footer and the project workspace rail never render inside Admin.
- Unmatched `/admin/*` paths render an admin-aware not-found page (no public chrome).
- All route search values are validated with Zod; malformed values are dropped.
- F22–F24 boundaries are `AdminRouteBoundary` (`src/features/admin/pages/admin-route-boundary.tsx`). They establish navigation, access, and filter contracts only; they contain no fake statistics or management controls. F25 must remove them as their phases land.

## Authentication integration and access contract

- Reuses F09: `useMockSessionStore`, `useMockSessionHydration`, persisted session key `specenter.mock-session.v1`, `signOut`, and `/login?redirect=…` recovery.
- Access policy: `src/features/admin/access/admin-access-policy.ts`.
  - `MockAdminAccess = loading | unauthenticated | denied | allowed`.
  - Allowed identities come only from `VITE_MOCK_ADMIN_ACCOUNT_IDS` (comma-separated), defaulting to the existing Google fixture `mock-user-google-01`.
  - Only the stable `MockSessionUser.id` is consulted. Display name, email, plan, profile revision, query parameters, and the mere presence of a session cannot grant access.
  - No public role switch, registration, admin login page, or self-promotion action exists.
- `AdminAccessBoundary` resolves the decision before page children mount. `loading` renders a neutral access-resolution screen; `unauthenticated` redirects to login with the admin path captured once; `denied` renders Access Denied without mounting the shell or any administrative query; `allowed` renders children.
- Access Denied uses approved copy and a compact 440 px composition: `Access denied`, `You don't have permission to access this page.`, `Back to Specenter` → `/app` when authenticated (public `/` otherwise).
- Limitation: this is a frontend UX boundary. Client-side guards and browser-persisted mock identities cannot authorize real administrative data. Production access must be independently authenticated and authorized by the backend.

## Admin Shell

| Concern           | Implementation                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------- |
| Shell             | `src/features/admin/shell/admin-shell.tsx` — one page scroll region; sidebar is sticky.         |
| Sidebar           | 240 px expanded / 64 px collapsed, `bg-background`, right border.                               |
| Topbar            | 52 px, `bg-surface`, route-derived section label, `Open Specenter ↗`.                           |
| Main content      | Fluid; 16/24/28 px responsive padding; 20 px section gap.                                       |
| Account control   | Actual configured identity avatar/name with `Administrator` label; collapsed shows avatar only. |
| Mobile/Tablet nav | Base UI modal drawer, same inventory, closes after navigation.                                  |

Navigation order (expanded group labels preserved; collapsed shows icons with labels/tooltips):

```text
Overview
Management: Users, Subscriptions, Transactions, Plans
Operations: AI Operations, System Health, Audit Logs
```

Active state is route-derived (`isAdminNavItemActive`); section items match nested detail paths, Overview is exact. Collapsing persists `specenter.admin-sidebar.v1` through `useSyncExternalStore` and never remounts the page or resets query state. The Mobile drawer's transient open state is not persisted. Keyboard, focus-visible, and reduced-motion behavior use existing primitives.

Admin Account Dropdown (210 px): identity header, Account settings (`/settings/account`, existing F18 boundary), Open Specenter (`/app`, same tab), Appearance submenu (existing F02 theme mechanism), separator, Log out. Logout removes the `['admin']` query namespace and calls the existing F09 `signOut`, then navigates to `/login`.

## FigCraft references

Inspected `design/figcraft/admin.figcraft`, page `47473` (“01 · Admin Overview”) and page `1` components. Covered Light/Dark pairs:

- `47474/49194` Desktop Shell & Account Dropdown, `47545/49265` Collapsed Navigation, `47597/49317` Access Denied, `47603/49323` Overview Default, `47728/49448` Operational Issues/Empty/Data Unavailable, `48975/49459` Tablet, `49043/49494` Mobile.
- Components: `47385` Topbar, `47389` Metric Group, `47407` Sidebar, `47443` Account Dropdown, `47451` Numbered Pagination, `47458` Cursor Pagination, `47466` Bulk Selection Bar; F23/F24 component sheets `48925`, `48959` inspected for reuse boundaries.

Visible copy was read from archive text nodes, not layer names. Adaptations:

- Active navigation uses `bg-accent` with `--accent-foreground` instead of the archive's low-contrast `#0086AD` text on `#00B8ED`.
- Cards use the existing 12 px radius token; source frames carry no explicit radius.
- Mobile topbar shows compact `Specenter`; desktop/tablet show `Open Specenter` with the outward arrow.
- Appearance is exposed through the existing account-menu submenu; the artboard omits it but the global mechanism must not be duplicated.

Original archives were not modified.

## Administrative mock repository

- Boundary: `src/services/admin.ts` (`AdminService.getOverview`, `AdminReadError('unavailable')`).
- Mock: `src/services/mock/admin.ts` (`createMockAdminService({ dataset, delayMs, readOutcome })`; UI has no scenario selector).
- Fixtures: `src/features/admin/fixtures/admin-fixtures.ts`, generated once per module load (`getAdminDataset`), not per render.
- Dataset: 1,248 deterministic synthetic users (1,210 older + 38 November registrations), 64 active/ending paid subscribers (8 ending), 3 expired paid records, Aug–Nov subscription/renewal/upgrade/extra-usage transactions, 3 pending payments, failed/expired attempts, 27 AI operation records (5 unresolved failures), 3 CLI sync records (2 unresolved).
- Source identities Jamie Wilson / Morgan Chen / Jordan Lee are real fixture records used by the recent table; the admin account is the actual mock session user, never hardcoded to Alex Morgan.
- Fixture clock: `2026-11-30T12:00:00.000Z`; UTC calendar-month boundaries. Historical timestamps never rewrite on load.
- Monetary values are integer minor units with explicit `USD`. No conversion rates exist; other currencies are excluded from USD totals. This dataset is not a production data boundary and exposes no real account, project, PRD, conversation, payment credential, or secret.

## Metric definitions

| Metric                  | Definition                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Total users             | All-time synthetic user records; no removed-account state is modeled. Period-independent.                                                                                                                                                                                                                                                                                                                                        |
| Active paid subscribers | Distinct users on Pro/Max with `active` or `ending` status and an entitlement end after the fixture clock. Pending purchases, free, and expired are excluded.                                                                                                                                                                                                                                                                    |
| Revenue                 | Confirmed simulated payments (`status=paid`, `confirmedAt` inside the period, USD). Subscription purchases, renewals, upgrades, and one-time Extra Usage are included; pending, failed, expired, refunded, and unconfirmed attempts are excluded. A paid transaction whose fulfillment is still pending remains confirmed revenue and is distinct from an unpaid attempt. Not audited revenue, profit, MRR, ARR, or net revenue. |
| New users               | `registeredAt` inside the selected period.                                                                                                                                                                                                                                                                                                                                                                                       |
| Needs attention         | Current-state counts: pending transactions = 3; unresolved failed AI operations = 5; unresolved CLI sync issues = 2; `ending` paid subscriptions = 8. Resolved failures are excluded.                                                                                                                                                                                                                                            |
| Recent transactions     | Newest by `occurredAt` then ID, limit 3, not period-filtered; the complete list belongs to F23.                                                                                                                                                                                                                                                                                                                                  |

Periods: `This month` = Nov 1–Dec 1 2026, `Last month` = Oct 1–Nov 1, `Last 3 months` = Sep 1–Dec 1. Total users and active paid subscribers do not change with the period; revenue and new users do.

Revenue chart: four fixed monthly buckets ending with the month containing the selected period endpoint (Aug–Nov for This month). Heights use a zero-based scale relative to the largest actual bucket; a zero bucket renders zero height (max = 0 is guarded). Labels and values come from the actual series. The chart is a four-bar CSS visualization with visible values and screen-reader text; the Revenue metric is a separate selected-period total. Source illustrative amounts are not claimed, because the synthetic series derives from varied plans, intervals, upgrades, and Extra Usage.

## Needs attention drill-downs

| Row                  | Destination            | Search            |
| -------------------- | ---------------------- | ----------------- |
| Pending payments     | `/admin/transactions`  | `?status=pending` |
| Failed generations   | `/admin/ai-operations` | `?status=failed`  |
| CLI sync failures    | `/admin/system-health` | `?issue=cli-sync` |
| Subscriptions ending | `/admin/subscriptions` | `?filter=ending`  |

Destinations validate their filter with Zod. No private account details or diagnostics are placed in query parameters.

## Shared administrative primitives

- `AdminDataTable<T>` — semantic table, typed columns, row identity, loading/empty/error states, optional current-page selection, optional action cell, bounded horizontal overflow, status text that does not rely on color. Filtering/pagination/mutations stay with the owner.
- `AdminNumberedPagination` — controlled `page`, `pageSize`, `totalItems`, page-size options, Previous/Next, first/last/neighborhood controls with an em-dash gap, 25 default. Range reconciliation runs for out-of-range pages; zero records render `Showing 0 of 0`. A page-size change is owned by the caller and reconciled through `reconcileAdminPage`.
- `AdminCursorPagination` — controlled `recordCount`, `pageSize`, `hasPrevious`, `hasNext`, loading, page-size selection. It never invents totals, page counts, or last pages. Filter changes reset the cursor to `null` in the owning feature; F21 has no cursor-backed management page and persists no cursor state.
- `AdminBulkSelectionBar` + `useCurrentPageSelection` — counts actual visible IDs, select-all current page, indeterminate header state, clear, owner-supplied actions. Selections reconcile when the visible page/filter changes. No destructive bulk action exists in F21; the trigger is disabled when no actions are supplied. `paginateAdminCursor` uses opaque base64 offset tokens for deterministic tests only.

## States and recovery

- Loading keeps shell/sidebar/topbar and skeletons the metric group, chart/attention regions, and transaction table.
- Data Unavailable uses approved copy and `Try again`, which calls the administrative mock read again. Retrieval failure never becomes zero counts. The current service exposes one snapshot, so independently recoverable sibling sections are not modeled.
- Empty Platform appears only when the dataset has no users, transactions, or AI operations. A genuine zero period shows `$0` / `0` and is not labeled empty; an empty recent-transaction collection has its own row state; zero attention counts remain visible.
- Query keys include account ID and period (`['admin','overview',accountId,period]`); the page uses a response only when both match. Logout removes the admin query namespace.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test` — 43 files / 371 tests passed; F21 adds `tests/unit/admin-domain.test.ts` (24) and `tests/unit/admin-ui.test.tsx` (19).
- `pnpm build` — client, SSR, and Nitro build pass; generated route tree contains the admin hierarchy.

Verified coverage: access states, login recovery, denied ordinary users, nested-route denial, nested detail section activity, no query-parameter promotion, logout session ending, sidebar order/active/collapse, route-derived topbar, overview metrics, period-independent vs period-dependent metrics, confirmed-payment-only revenue, currency isolation, immutable fixture amounts, attention counts, recent ordering, empty vs unavailable, retry, numbered/cursor pagination ranges and boundaries, and current-page selection with indeterminate state.

## Limitations and F26 browser cases

- No production administrator authentication, backend authorization, role store, analytics, reconciliation, refunds, usage correction, monitoring, audit collection, or administrative API. Client-side checks are not security.
- The simulated access policy resolves synchronously from configuration and the mock session; a distinct "administrative access unavailable" result is therefore not reachable and is treated as denied. Only retrieval failure of platform data has a separate unavailable state.
- The F09 mock store has no dedicated session-load error state; `initializing` resolves to `unauthenticated`, which follows login recovery. A genuine session-load failure cannot be rendered separately without extending F09.
- Administrative identity configuration is an explicit frontend fixture allow-list; there is no account-creation or role-switch UX.
- Single demonstration currency (USD). No annual price resolution, tax, refund, or conversion policy.
- No destructive bulk operations or fake management pages.
- Browser-unverified and assigned to F26: direct admin navigation, Access Denied presentation, expanded/collapsed resizing, account dropdown menus (including Appearance/logout), Open Specenter, period selector, revenue chart rendering, attention navigation, View all transactions, responsive drawer and focus trapping, mobile account-menu accessibility, table overflow, Light/Dark switching across all states, keyboard navigation, and future management-route integration. No pixel-perfect parity is claimed.

F22 may reuse the shell, access boundary, repository identities, subscription lifecycle, numbered pagination, current-page selection, responsive tables, and existing feedback primitives. Do not start F22 as part of F21.

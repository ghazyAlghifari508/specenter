# F24 — AI Operations, System Health, Audit Logs & Administrative Feedback

Status: implemented frontend prototype completing the administrative navigation. Typecheck, lint, format, unit/UI tests, and production build pass. Browser/device QA remains F26. All operations, service states, incidents, audit entries, retries, and reviews are simulated; no provider, monitoring, job-queue, or audit backend exists.

## Routes

| Route                               | Implementation                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/admin/ai-operations`              | Period metrics, filters, cursor-paged operation list; `?status=failed` intent                          |
| `/admin/ai-operations/$operationId` | Failure investigation, `Review usage`, `Retry operation`                                               |
| `/admin/system-health`              | Simulated services, background jobs, CLI sync issues, cursor-paged incidents; `?issue=cli-sync` intent |
| `/admin/audit-logs`                 | Filterable, cursor-paged synthetic audit entries with detail dialog                                    |

All previously temporary admin boundaries are now real pages. F25 must verify that no obsolete boundary remains.

## FigCraft references

Inspected `design/figcraft/admin.figcraft`:

- Page `49191` (“05 · AI Operations”): `48554` Operations List, `48662` Operation Detail & Failure Investigation.
- Page `49192` (“06 · System Health & Audit Logs”): `48731` Services & Incident History, `48825` Audit List.
- Page `49193` (“07 · Data Management & Feedback”): `48925` Data Management Components (F21 cursor/numbered/bulk primitives reused), `48959` Administrative Feedback States, `49172` Sensitive Confirmation / Mobile.
- Dark counterparts `50427`, `50535`, `50616`, `50710`, `50836`, `50870`, `50885` use the existing semantic tokens. Mobile frames `49133`, `49145`, `49160` were not inspected in detail; responsive layouts reuse the shared table/drawer conventions. No pixel-perfect claim is made.
- Source middle-dot separators were replaced with em dashes or separate lines per the ZERO DOTS rule. Illustrative artboard metrics (1,284 / 1,259 / 25 / 23s) are not reused; metrics derive from the synthetic operation collection.

## Data foundation

- `AdminAiOperationRecord` gains `displayId` (`OP-…`), `provider` (“Configured provider”), `durationSeconds`, sanitized `errorCategory`, `usageAccounting` (`applied`/`requires-review`), and `retriedAt`.
- Operation timestamps were moved to the fixture’s November window so the 24-hour/7-day/30-day periods contain data. Counts remain 27 operations: 20 succeeded, 5 unresolved failures, 2 resolved failures; the F21 Needs Attention count is unchanged until a review occurs.
- `AdminIncidentRecord` and `AdminAuditEntry` are added to the dataset: 4 simulated incidents and 30 deterministic audit entries. Audit entries are synthetic and are **not** collected from live administrator actions.
- Persistence adds an `operations` override map to `specenter.mock-admin.v1` with a `{}` default, so earlier F21–F23 blobs still load. Retry and usage-review changes survive reloads and are shared by service instances.
- `getOverview` now merges persisted user, transaction, and operation overrides before deriving the snapshot, so reviewing a failed generation reduces the Overview failed-generations attention count.

## AI Operations

- Header metrics for the selected period (`Last 24 hours` default, `Last 7 days`, `Last 30 days`): operations, completed, failed, average duration. Derived from the period’s operations and independent of row filters.
  - Last 24 hours: 5 operations, 2 completed, 3 failed, 48s average.
  - Last 7 days: 21 / 14 / 7 / 40s.
  - Last 30 days: 27 / 20 / 7.
- Filters: operation ID/name search, operation type, status, provider, sort; each resets the cursor. The `?status=failed` intent seeds the failed filter.
- Cursor pagination (`AdminCursorPagination`) shows actual returned records, previous/next availability from opaque cursors, page-size options, loading-disabled states, and resets on page-size change. No totals or last page are fabricated.
- Detail: associated user ID/name, status, duration, sanitized error category, usage accounting, occurrence date, and retry state. Actions:
  - `Review usage` marks a failed operation’s accounting as applied and the failure resolved. It does not change the user’s monthly balance.
  - `Retry operation` records a retry request (`retriedAt`) for failed operations only, once. It never fabricates a successful generation or charges usage.
  - Success/failure is reported both by the shared feedback banner and a toast; disabled states reflect the operation.

## System Health

- Simulated service list: Application API, Database, Background workers, AI provider (`Degraded`), Payment integration, CLI synchronization. Status labels carry meaning; degraded uses the warning token.
- Background jobs: Queued 4, Running 2, Failed 5. Last-checked timestamp is the fixture clock.
- `Refresh status` re-reads the synthetic snapshot and reports success or failure through the feedback banner and a toast. No polling or real monitoring exists.
- CLI synchronization issues: 2 unresolved simulated issues with user and date. The `?issue=cli-sync` intent shows a “Filtered to CLI synchronization failures” banner with a clear action; the issues section remains visible.
- Incident history: simulated incidents (investigating/resolved) with cursor pagination and a detail dialog (service, start, status, summary). No incident detection is implemented.

## Audit Logs

- Columns: Action, Target, Performed by, Date, Result, Detail (`View`).
- Filters: search action/target/detail, action, administrator, date range, sort. Cursor pagination with page-size selection.
- Detail dialog shows action, target, administrator, date, result, and the synthetic description. Results are labeled Success/Failure (not color-only).
- Entries are deterministic fixtures covering bans, suspensions, restores, extensions, plan updates, usage corrections, payment verification, session revocations, and revocations. They are not a live audit trail.

## Shared feedback and sensitive confirmations

- `AdminFeedbackBanner` implements the administrative feedback states (success, danger, info) with neutral surfaces and accessible roles; used by operation review/retry and status refresh, alongside existing toasts and the F22 partial-update messaging.
- Sensitive confirmations (ban/restore, revoke subscription) keep the approved copy and type-BAN confirmation. Below the `sm` breakpoint they render as a bottom sheet (full width, anchored to the bottom, top corners rounded) matching the mobile Sensitive Confirmation frame. This is browser-unverified and assigned to F26.
- Cursor pagination is reused by operations, incidents, and audit logs; numbered pagination remains on entity lists; bulk selection remains on Users.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test` — 49 files / 412 tests passed. F24 adds `tests/unit/admin-operations.test.ts` (6) and `tests/unit/admin-operations-ui.test.tsx` (5), covering period metrics, cursor paging, filters and the failed intent, sanitized failure detail, retry/review guards, overview attention reflection, service/job/CLI/incident snapshots, audit filters and paging, identity guards, and the UI review/retry, health, incident, CLI-intent, and audit-detail flows.
- `pnpm build` — client, SSR, and Nitro build pass.

## Limitations and F26 browser cases

- Frontend-only: no real monitoring, incident detection, queue metrics, audit collection, provider troubleshooting, retry execution, or usage correction. Retry requests and usage reviews are administrative projections; they do not rerun generation or modify a user’s balance.
- Audit entries are synthetic fixtures; live administrator actions are not appended to them in this phase.
- No polling; status changes only on refresh/refetch. Data is local-storage only; no cross-tab synchronization.
- Mobile bottom-sheet confirmations and responsive tables are implemented but not browser-verified.
- F26 browser cases: operations filters/period metrics and cursor navigation, failure detail review/retry with keyboard/focus, health refresh and incident dialog, CLI deep link and clear action, audit filters/pagination/detail, mobile bottom-sheet confirmations, Light/Dark across all states, and direct nested route access. Mobile frame parity is unverified.

The administrative application now covers all approved navigation destinations (Overview, Users, Subscriptions, Transactions, Plans, AI Operations, System Health, Audit Logs) with shared primitives and synthetic data. F25 remains a separate verification phase; do not start it as part of F24.

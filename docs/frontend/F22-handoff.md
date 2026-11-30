# F22 — Users Management, User Detail, Account Restrictions, Subscriptions Management & Usage Correction

Status: implemented frontend prototype on top of the F21 admin shell. Typecheck, lint, format, unit/UI tests, and production build pass. Browser/device QA remains F26. Every account, subscription, restriction, and usage value is simulated; no backend authorization, billing, analytics, or administrative API exists.

## Routes and filters

| Route                                  | Implementation                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| `/admin/users`                         | `AdminUsersPage` — list, search, plan/status filters, sort, numbered pagination |
| `/admin/users/$userId`                 | `AdminUserDetailPage` — Overview/Subscription/Transactions/Account history tabs |
| `/admin/subscriptions`                 | `AdminSubscriptionsPage` — list, filters, expiration, grant, pagination         |
| `/admin/subscriptions/$subscriptionId` | `AdminSubscriptionDetailPage` — plan, period, usage, administrative actions     |

Validated search parameters: users accept `search`, `plan`, `status`, `sort`, `page`, `pageSize`; subscriptions accept those plus `status`, `expiration`, and the F21 `filter=ending` intent. Malformed values are dropped. List filters are seeded from the validated route intent and then owned locally by the page (they are not re-synchronized to the URL after interaction).

The same F21 access boundary applies to every route and nested detail. Administrative mutation calls also require a non-empty admin identity and reject it with a `forbidden` failure; the mock service still trusts the frontend boundary and does not claim production authorization.

## FigCraft references

Inspected `design/figcraft/admin.figcraft`:

- Page `49188` (“02 · Users Management”): `47740` User List, `47851` Filtered & Bulk Selection, `47946` User Detail (Overview), `48022` Restriction Dialogs & Tabs.
- Page `49189` (“03 · Subscriptions”): `48073` Subscription List, `48171` Subscription Detail, `48244` Actions & Usage Correction.
- Dark counterparts `49509/49620/49715/49791/49905/50003/50076` follow the F21 semantic tokens.

Visible copy and columns come from the archive text nodes. Mobile/tablet frames (`49010`, `49058`, `49079`, `49089`) were not inspected in detail; layouts rely on the shared responsive table, drawer, and stacked page conventions. No pixel-perfect claim is made. The archive's illustrative subscription pagination count (“of 1,248”) is not reused: the synthetic subscription total is 67.

## Administrative dataset extension

- `AdminUserRecord` gains `userId` (`usr_1042`…), `signInProvider`, `monthlyUsagePercent`, and an optional seeded `restriction`.
- `AdminSubscriptionRecord` composes the F19 `BillingSubscription` and `UsageBalance` shapes with `source` (`paid`/`granted`), `linkedTransactionId`, and `updatedAt`. There are 67 records: 64 active/ending paid subscribers plus 3 expired.
- Transactions gained a stable display code (`TX-1001`…); the linked transaction column uses it.
- Source identities now include Jamie Wilson, Morgan Chen, Jordan Lee, Alex Morgan, Taylor Brooks (seeded suspended), Alex Rivera (`mock-user-github-01`, the F09 GitHub fixture), and Casey Smith.
- Seeded restrictions match the approved frames: Taylor Brooks suspended until `2026-12-06`, Jordan Lee banned indefinitely. Restrictions are account-level and do not alter subscription entitlement or the F21 active-subscriber metric in this prototype.
- Persistence: `specenter.mock-admin.v1` holds `restrictions`, `users`, `subscriptions`, and `events`. Store values override fixtures; an explicit `null` restriction clears a seeded restriction (restore). Reads merge overrides on every call, so two service instances sharing storage observe the same state.
- Administrative reads and mutations use the deterministic fixture clock `2026-11-30T12:00:00.000Z`. Real-clock passage is not modeled; suspended restrictions resolve as active once `endsAt` is at or before that clock.

## Users management

- Header count uses real totals (`1,248 users`, or `N matching users` when filtered).
- Filters: `Search name or email…`, plan, account status, and sort (`Newest first`, `Oldest first`, `Highest monthly usage`), with `Clear filters` when active.
- Columns: Name (name — email), Plan, Monthly AI usage, Joined, Status, Action (`View`). Status text is Active / Suspended / Banned; color is secondary.
- Numbered pagination uses the F21 primitive (25 default, page-size options, em-dash gaps, out-of-range reconciliation).
- Current-page selection with an indeterminate header checkbox and the shared bulk bar. Bulk actions are `Suspend selected` (active selected rows only) and `Restore selected` (restricted selected rows only); unavailable actions are disabled. No platform-wide selection or destructive delete exists.
- Bulk and single-account mutations use the same approved dialogs. Partial bulk outcomes report `N of M accounts updated` with the first failure; a single failure stays inline in the dialog.

## User detail and restrictions

- Header: back link, avatar initials, name, email, account status, and an `Actions` menu.
- Actions: Suspend account (active only), Ban account (not already banned), Restore access (restricted only), Revoke subscription (existing non-expired subscription only).
- Tabs: Overview (Account information: user ID, provider, registered, account status; Current subscription: plan/interval, status, renewal, monthly usage, extra usage), Subscription (summary and link to subscription detail), Transactions (deferred to F23), Account history.
- Account history merges deterministic system events (registered, signed-in, subscription start, latest confirmed payment) with persisted administrator events; administrator events sort first on equal timestamps.
- Approved dialogs:
  - Suspend: duration (1/3/7/14/30/90 days) and reason; sets `endsAt = fixture clock + duration`.
  - Ban: reason and `Type BAN to confirm`; indefinite restriction. The confirmation token is re-validated by the service.
  - Restore: current status/end and reason; clears the restriction.
- Validation failures are inline; success emits the existing toast primitive. Every action records an administrator event with actor, reason, and timestamp (bounded to 300 persisted events).

## Restricted user UX

- `AccountRestrictionGate` wraps the user-application layout (`src/routes/_user.tsx`). It reads only the signed-in account's persisted restriction from `admin-store`, so ordinary user routes do not load the administrative fixture graph.
- Suspended: `Account suspended` plus `Your access to Specenter has been temporarily restricted. Suspension ends: …`, `Contact support`, and `Log out`.
- Banned: `Account restricted` plus `You no longer have access to Specenter.` and the same actions.
- Read errors fail open; the gate never locks a user out because local storage failed.
- Demo path: as the Google admin, open Users, search `alex.rivera`, suspend the account, then sign in with GitHub. The Google admin identity is not a synthetic dataset user, so it is unaffected unless a restriction record exists for `mock-user-google-01`.

## Subscriptions management

- Header `Grant subscription` opens the grant dialog (user name/email, plan, period end, reason). Grant creates `sub_granted_<accountId>`, source `granted`, active monthly subscription, and updates the user projection (plan, status, start/end, 0% usage). It rejects an existing subscription, unknown or ambiguous users, and a past period end.
- Filters: `Search user…`, plan, status (active/ending/expired), expiration (`Any`, `Next 30 days`, `Expired`), and sort (`Recently updated`, `Period end`, `Highest monthly usage`).
- Columns: User, Plan, Source, Period end, Monthly AI usage, Status, Action (`View`).
- Subscription detail: `sub_2041 — Jamie Wilson` title, actions `Change plan`, `Extend`, `Correct usage`, `Revoke`, and rows for subscription ID, current plan/interval, source, current period, monthly usage with reset, linked transaction, status, and any scheduled plan change. A functional usage meter exposes `aria-valuenow`.
- Change plan schedules `scheduledPlanId` for the next period (the current plan and interval remain unchanged). It requires an active subscription, no existing scheduled change, and a different target plan. Interval changes are not modeled.
- Extend requires a later expiration; it updates the subscription period end, the usage reset date, and the user projection. It does not clear a scheduled change or `cancelAtPeriodEnd`.
- Correct usage accepts 0–100%, recomputes integer monthly usage from the granted allowance, increments the usage revision, records an optional related operation ID in the event summary, and updates the list/detail usage percentage.
- Revoke expires the subscription immediately (status `expired`, usage inactive, user status expired, scheduled change cleared) and requires confirmation plus a reason. Expired subscriptions cannot be changed, extended, corrected, or revoked again.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test` — 45 files / 388 tests passed. F22 adds `tests/unit/admin-management.test.ts` (10) and `tests/unit/admin-management-ui.test.tsx` (7), covering user paging/search/filter/sort, detail reads and events, suspend/ban/restore persistence, expired-suspension resolution, subscription filters and the ending intent, grant/change/extend/correct/revoke validations, usage arithmetic, persisted state across service instances, dialog validation, the usage-correction UI flow, and the restricted-user gate.
- `pnpm build` — client, SSR, and Nitro build pass.
- The suite grew to 45 files; the timing-sensitive Tiptap and dashboard interaction suites occasionally exceeded the previous 5s budget under parallel load. `vitest.config.ts` now uses six workers and a 10s per-test ceiling (no assertions, files, or checks were weakened). Two consecutive full runs then passed 45 files / 388 tests.

## Limitations and F26 browser cases

- Frontend-only prototype: no production authentication, authorization, billing, refunds, proration, plan catalog mutation, or audit backend. Client-side guards and local storage are not security.
- `scheduledPlanId` is a local schedule only; no payment, renewal, or interval change applies. Extending an ending subscription does not resume it. Restrictions do not cancel subscriptions.
- Usage corrections are manual percentage overrides, not metered operation reconciliation. Administrator events are synthetic and capped.
- The restricted gate reads only persisted restrictions for the signed-in account; seeded fixture restrictions belong to other synthetic accounts. Expiry uses the fixture clock.
- No cross-tab synchronization; storage failure fails reads safe and mutations report a storage error.
- F26 browser cases: users search/filter/clear, sort, pagination and page-size changes, bulk selection with menu and confirmation, single suspend/ban/restore dialogs with keyboard/focus, user detail tabs and actions menu, grant/change/extend/correct/revoke dialogs and toasts, subscription filter deep link from Needs Attention, responsive tables and drawer, Light/Dark across every state, restricted screen and log out, and direct nested route access. Mobile frame parity is unverified.

F23 remains responsible for Transactions and Plans (including Extra Usage Packages), and F24 for AI Operations, System Health, Audit Logs, and the completed administrative feedback/sensitive-action coverage. Do not start F23 as part of F22.

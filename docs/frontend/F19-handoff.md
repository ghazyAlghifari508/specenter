# F19 — Plan & Billing, Subscriptions, Monthly AI Usage & Checkout Handoff

Status: implemented. Automated type, lint, format, unit, and production-build checks pass. Browser/device QA remains F26; the payment lifecycle, full history, invoice detail/download, and payment-method update were completed in F20 (`docs/frontend/F20-handoff.md`).

## Routes and shared shell

- `/settings/billing` → `BillingPage` inside the reused F18 `SettingsLayout` (`src/features/billing/components/billing-page.tsx`).
- `/settings/billing/plans` → full-width `PlanSelectionPage` without the persistent Settings sidebar (`src/routes/_user/settings_.billing.plans.tsx`).
- `/settings/billing/checkout` → F20 checkout page consuming the stored validated intent.
- `/settings/billing/history` → F20 paginated canonical history (`page`, default 1, page size 5).
- `/settings/billing/payment-method` → compatibility redirect to `/settings/billing`; updates now use the F20 dialog.
- Billing is account-scoped, uses the current F09 mock identity, and does not create another account. The F18 topbar/sidebar/tablet/mobile navigation and Appearance mechanism are unchanged.
- `AccountDropdown` reads the canonical plan for its plan badge and keeps existing navigation, Appearance, and logout behavior.

## FigCraft references inspected

Source: `design/figcraft/user.figcraft`, page `46460` (“10 · Plan & Billing”), 24 Light + 24 Dark frames. F19 primary frames: `46461`, `46505`, `46584`, `46640`, `46701`, `46752`, `66036`, `46804`, `46850`, `46911`, `47132`, `47158`, `47206`, `47267`, `47303` and their listed Dark counterparts. Components: `46382` component sheet, `46387`, `46396`, `46405`, `46414`, `65919`, `46425`, `46434`, `46440`, `46450`; public pricing `763`/`7702`/`7778`/`8523`. Exact copy, geometry, typography, radii, fills, and Light/Dark treatments were read from the archives; no pixel-perfect claim is made.

The nine shared F20 pairs (`46961/65500`, `66097/66196`, `46999/65538`, `47016/65555`, `47041/65580`, `47072/65610`, `47099/65637`, `47332/65869`, `47353/65890`) are implemented in F20; see `docs/frontend/F20-handoff.md` for coverage and adaptations.

## Shared catalog and commercial policy

- `PLAN_CATALOG`, `PLAN_ORDER`, and `PlanId` remain owned by F05 (`src/features/pricing/pricing-content.ts`). F19 adds presentation/eligibility/fixture helpers without replacing the public catalog or inventing final paid prices.
- Final Pro/Max prices, allowances, annual pricing, proration, tax, refunds, payment methods, and extra-usage expiration remain unresolved.
- Prototype demo values: Free 68/100 used, Pro 80/100, Max 120/250; extra packages 50/$9.00, 100/$16.00, 250/$35.00 (USD minor units); Pro checkout illustration is retained only as a fixture constant. Extra Usage UI labels numeric offers as prototype demo pricing.
- Monetary totals use integer minor units; display formatting splits major/minor units without floating-point totals.

## Canonical billing domain and persistence

- Single account-scoped store: `specenter.mock-account-subscriptions.v1`, now holding full `AccountBillingRecord` entries and normalizing legacy F18 entries on read. No second billing database exists.
- `AccountBillingRecord`: `subscription` (plan, lifecycle, interval, period start/end, cancel-at-period-end, scheduled plan, revision), `usage` (monthly grant/use/reset, extra grant/use, availability, period id, revision, consumed operation ids), non-sensitive `paymentMethod`, and `transactions`. Zod validates non-negative/integer usage and rejects used > granted.
- `getBilling` falls back to an ephemeral Free record for a valid account and does not persist it just by opening Billing. Expiry/monthly-reset reconciliation is persisted only when a stored record actually changes.
- Reads/mutations require the current persisted account; missing/deleted accounts reject and cannot be recreated by reads or stale operations.
- F18’s deletion projection (`readAccountSubscription` / `hasActivePaidSubscription`) derives from this same record. Ending subscriptions count as still entitled for the deletion notice; expired/free do not.
- F18 account deletion now removes the account’s billing record in the same rollback-aware local transaction as its project library and session.

## Lifecycle and actions

- Lifecycle: `free → active → ending → expired`, with `ending → active` on resume before period end. Reaching a period end without a confirmed simulated payment marks the subscription expired; no renewal is inferred.
- Cancellation sets `ending`, `cancelAtPeriodEnd: true`, clears any scheduled plan change, and preserves period, usage, and transactions. Resume is valid only for an unexpired ending subscription and removes scheduled nonrenewal without charging.
- Downgrades schedule `scheduledPlanId`, keep the current effective plan/status active, and preserve projects. A second conflicting schedule is rejected; cancellation clears the schedule. Upgrades/renewals create checkout intents only.
- Plan actions derive from actual lifecycle: Free→Upgrade; Active Pro→Free downgrade/Pro current/Max upgrade; Active Max→Free/Pro downgrade/Max current; Ending→current only; Expired→Free current/plan renew/higher upgrade.
- Expired plans show `(Expired)` and inactive allowance copy, never an active 0/N meter or paid extra-usage action.

## Usage policy

- `computeUsageNumbers` derives remaining and consumed percentages. Exhausted monthly usage is 100% (the source’s contradictory 92% is corrected); zero grants have no percentage; unavailable usage returns null and is never treated as zero remaining.
- `allocateUsage` is monthly-first, rejects requests exceeding all eligible usage without partial deduction, and disables extra allocation for Free/expired accounts.
- `applyMonthlyReset` resets used monthly allowance at the configured boundary, advances the boundary, does not roll unused allowance into extra usage, does not alter extra usage, and is idempotent. Yearly billing intervals do not control monthly reset timing.
- AI operation classification inventories existing F11–F16 AI/manual/local operations with `configuredDemoAmount: null`; no production per-operation cost is invented. Controlled `commitUsage` accepts explicit demo amounts, is monthly-first, validates account/usage revision, deduplicates operation IDs, and writes one coherent balance update.
- Existing mock AI workflows retain their existing conditional outcomes. Their insufficient-usage actions now open the shared contextual `UsageLimitDialog` through `UsageLimitAction` (Discovery analysis, Tech Stack recovery, PRD generation, AC generation, PRD Assistant, Task Assistant). Manual editing, Kanban, export, proposal review/apply, navigation, and Account/Billing remain free.

## Billing UI

- Free, Active Pro/Max, Ending, and Expired cards; 740px desktop column, fluid tablet/mobile, natural content height.
- Monthly and extra meters are visually distinct and use consumed-allowance progress bars with accessible values. Extra usage is hidden for Free/expired; ending paid subscriptions remain eligible per source.
- Payment method is shown only when actual non-sensitive metadata exists and the subscription is active/ending. No fabricated Visa is added to Free accounts.
- Billing History summary uses semantic desktop table and compact mobile rows; columns Date/Description/Amount/Status/Invoice. Paid-with-null-amount displays “Paid invoice” rather than inventing a charge; expired/pending/failed rows do not receive fabricated invoice links. Empty copy appears only for an empty collection. History failure is independent from subscription data.
- Loading keeps the Settings shell with source-shaped skeletons. Full retrieval failure uses `Couldn't load billing details.` and never converts failure into Free. Mutation failure uses `Couldn't update subscription.` / `No plan changes were applied…`. Payment-method update success/failure is implemented in F20.

## Extra usage, plans, and checkout

- Add Extra Usage dialog: accessible radio group, default middle package, actual selected quantity/price, live total, prototype-demo note, Cancel and Continue to payment. Selection does not mutate balances. Continue revalidates eligibility and revision through `createCheckoutIntent` and writes a session checkout intent.
- Plan Selection: full-width three-card Free/Pro/Max layout; current/Upgrade/Downgrade/Renew/Unavailable/Scheduled derived from lifecycle; paid prices remain placeholders; F05 billing-interval intent is preserved when no existing interval, and existing subscription interval wins.
- Upgrade confirmation derives current/target plans, target allowance text, “Immediately upon payment”, and “Calculated at checkout”; it creates an upgrade/subscribe intent and does not activate anything. Downgrade confirmation shows next-period effective date and project preservation; confirming schedules the change.
- Checkout intent schema: `{version, id, accountId, purpose: subscribe|upgrade|renew|extra-usage, subscriptionRevision, targetPlanId, billingInterval, extraUsagePackageId, extraUsageQuantity, demoQuote, returnDestination, createdAt}`. Purposes are validated against current lifecycle; amounts come from package/context, never route query; return destinations are sanitized internal paths. Intents are stored in `sessionStorage` under `specenter.checkout-intent.v1`.
- Checkout/history/payment-method boundaries from F19 were replaced by the F20 simulated payment lifecycle, paginated history, invoice detail/download, and payment-method dialog. No real payment provider, card entry, fake success, or invoice fabrication was introduced; entitlement changes happen only after confirmed mock payment fulfillment.

## F20 continuation

F20 implemented the forward work against the F19 contracts: it consumes the stored checkout intent, creates a deterministic pending mock payment, checks status through the mock provider, records confirmation separately from fulfillment, applies a deduplicated entitlement update, and writes immutable invoices. Full history pagination, invoice detail/download, and payment-method update are complete. Deviations or documented limitations are recorded in `docs/frontend/F20-handoff.md`.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test` — 39 files / 289 tests passed (F19 adds `tests/unit/billing-domain.test.ts` and `tests/unit/billing-ui.test.tsx`).
- `pnpm build` — client, SSR, and Nitro build pass.
- F18 tests were updated only where recovery actions intentionally changed from direct links to the shared usage-limit action. Vitest remains capped at 8 workers from F18.
- Original FigCraft archives remain unchanged. No payment SDK, Midtrans module, database driver, or new state framework was added.

## Limitations / F26 browser cases

- No real purchase, subscription creation, recurring billing, payment-provider request, card entry, Midtrans Snap, webhook, production invoice, tax, refund, proration, AI metering, automatic top-up, pay-as-you-go, scheduler, or production pricing.
- Prototype billing uses localStorage/sessionStorage only; cross-tab synchronization is not implemented. Monthly reset/expiry uses the client clock and deterministic fixtures.
- Consumed operation identity history is bounded to the latest 200 entries.
- Invoice/history/payment-method boundaries were superseded by the F20 pages and dialog; the legacy `/settings/billing/payment-method` route redirects to billing.
- Browser QA for nested menus, dialog focus, radio selection, plan-card layout, usage meters, dialog-from-workspace flows, manual editing after exhaustion, responsive transaction rows, theme switching, and checkout handoff navigation remains F26. No physical-device or pixel-perfect claim is made.

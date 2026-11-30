# F23 — Transactions, Reconciliation & Plans/Pricing Management

Status: implemented frontend prototype on top of the F21/F22 admin foundation. Typecheck, lint, format, unit/UI tests, and production build pass. Browser/device QA remains F26. All payments, reconciliation, plan prices, allowances, and packages are simulated; no provider, payment, catalog, or administrative API exists.

## Routes

| Route                                | Implementation                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| `/admin/transactions`                | List with search, status, type, date-range, sort, and numbered pagination       |
| `/admin/transactions/$transactionId` | Detail, activation-mismatch banner, `Verify payment status`, `Retry activation` |
| `/admin/plans`                       | `Plans & Pricing` with `Plans` and `Extra usage packages` tabs                  |

Validated search parameters: `status` (F21 pending intent preserved), `search`, `kind`, `dateRange`, `sort`, `page`, `pageSize`. The F24 boundaries for AI Operations, System Health, and Audit Logs remain unchanged. The F21 “View all transactions” and pending-payments deep links now resolve to the real list.

## FigCraft references

Inspected `design/figcraft/admin.figcraft`, page `49190` (“04 · Transactions & Plans”):

- `48280` Transaction List, `48375` Transaction Detail & Reconciliation, `48447` Plans List, `48530` Create/Edit & Review Changes, `50901` Extra Usage Packages.
- Dark counterparts `50127`, `50222`, `50294`, `50377`, `50984` applied through the existing semantic tokens.
- Mobile frames `49106` (Transactions) and `49118` (Plans) were not inspected in detail; the shared responsive table and stacked controls are used without a pixel-parity claim.

Visible copy was taken from archive text nodes. Source middle-dot metadata separators were replaced with em dashes per the ZERO DOTS rule. The illustrative transaction count (“of 1,248”) is not reused; the synthetic transaction total is derived from fixtures.

## Administrative dataset extension

- Transactions gained `providerReference` (`pay_ref_…`) and `packageId` (extra usage only); `displayId` remains the visible `TX-…` identity.
- `AdminPlanEntry`: canonical `free`/`pro`/`max` ids, name, monthly USD price, monthly allowance, extra-usage eligibility, availability (`published`/`draft`/`archived`), display order, update time.
- `AdminPackageEntry`: `extra-usage-50/100/250` ids, name, quantity, one-time USD price, eligible plans, availability, display order, update time.
- Seeds follow the F23 artboards: Free `20 / mo`, Pro `100 / mo`, Max `350 / mo`; `$0`, `$19.00`, `$49.00`. These are an administrative demonstration catalog and are **not** connected to the F19/F20 user checkout fixtures. Final commercial pricing remains unresolved; the user-side Max price is still not quoted.
- Persistence adds `transactions`, `plans`, and `packages` maps to `specenter.mock-admin.v1`. New maps default to `{}`, so an F22-era persisted blob still loads its restrictions, users, subscriptions, and events.
- Derived counts: plan users from the synthetic user projections (`1,181` Free, `56` Pro, `11` Max); package users are distinct paid purchasers of that package (`3`, `3`, `2`). These differ from the illustrative artboard numbers, which reuse plan counts.

## Transactions and reconciliation

- List columns: Transaction ID, User, Plan/purchase description, Amount, Status, Date, Action (`View`).
- Filters: search by transaction ID, user name, or account email; status; type (purchase, renewal, upgrade, extra usage); date range (any, last 7 days, last 30 days); sort (newest, oldest, highest amount). Pagination reuses the F21 primitive.
- Detail shows immutable transaction ID, provider reference, purchased item, amount with currency, payment status, and subscription activation. The amount, provider reference, description, and date are never edited by reconciliation.
- Mismatch rule: payment `paid` while fulfillment is not `applied`. The banner reports payment status and activation state and states that retry does not charge again.
- `Verify payment status` is deterministic: a `pending` transaction becomes `paid` with a fixture-clock confirmation and unchanged fulfillment, exposing an activation mismatch; paid/failed/expired attempts are returned unchanged. `Retry activation` is valid only for a paid, not-yet-applied transaction and sets fulfillment to `applied`; repeating it is rejected.
- Reconciliation updates the **administrative projection only**. It does not mutate another account's local F19/F20 billing entitlement. Status/fulfillment overrides are persisted; amounts and historical records are untouched.
- Empty, loading, error, and retry states use the shared administrative table and query conventions.

## Plans and extra usage packages

- Plans table: Plan, Monthly price (`$0`, `$19.00`, `$49.00`), monthly allowance with extra-usage eligibility (`100 / mo — Extra usage: Enabled`), derived users, availability, Action.
- Packages table (same `/admin/plans` surface): Package, One-time price, eligible plans (`Pro, Max — One-time`), derived purchasers, availability, Action.
- Filters: name search, availability, and display-order/name sorting, applied by the owning page to the small catalog lists.
- Create and edit use the source’s two-step flow: an edit form (`Plan name`, `Monthly price`, allowance, extra usage, availability) → `Review changes` → diff with previous/next values, affected subscriptions (plans) or purchasers (packages), effective date (`Next billing period` / `New purchases`) → `Confirm changes`. `Back` returns to the form.
- Archive is confirmed in-dialog. Archived entries are no longer offered and keep historical purchases; they can be edited back to another availability. Creating a plan/package accepts a name and generates a stable slug id (`plan-<slug>`, `extra-usage-<quantity>`); duplicate names, duplicate package quantities, unknown ids, past/invalid values, and Free-eligible packages are rejected.
- Catalog edits never alter existing transaction amounts, user subscriptions, or the F19/F20 user checkout. Custom plans are catalog metadata with zero users and are not wired to product surfaces.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test` — 47 files / 401 tests passed. F23 adds `tests/unit/admin-finance.test.ts` (9) and `tests/unit/admin-finance-ui.test.tsx` (4), covering transaction paging/search/filter/sort, pending and date-range intents, detail mismatch detection, verified pending payments, retry idempotence guards, immutable amounts, identity guards, plan/package listing and derived counts, create/edit validation, archive rules, persistence across service instances, F22-state migration, and the UI review/confirm and reconciliation flows.
- `pnpm build` — client, SSR, and Nitro build pass.

## Limitations and F26 browser cases

- Frontend-only: no real provider verification, payment confirmation, entitlement application, refund, chargeback, proration, tax, or catalog backend. Reconciliation does not grant or remove user entitlement.
- The administrative catalog is a separate synthetic source and is not wired to the user billing demo; plan/package price edits therefore do not change checkout behavior.
- Custom plans and packages are catalog metadata only; no public pricing surfaces are generated.
- Transaction overrides are local-storage only; no cross-tab synchronization. Re-verifying a payment that is already paid/failed is a no-op.
- F26 browser cases: transaction search/filters/pagination, detail reconciliation with keyboard/focus, plan/package review dialogs and archive confirmations, tab switching, responsive tables, Light/Dark across all states, deep links from Needs Attention/Overview, and direct nested route access. Mobile frame parity is unverified.

F24 remains responsible for AI Operations, System Health, Audit Logs, and the shared administrative feedback/sensitive-action completion. F25 must verify that no obsolete temporary boundary remains for Transactions or Plans. Do not start F24 as part of F23.

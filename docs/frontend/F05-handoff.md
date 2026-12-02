# F05 Handoff — Pricing Page, Plan Comparison & Extra AI Usage

## Route & Implemented Sections

Replaced the F03 `/pricing` placeholder in [`src/routes/_public/pricing.tsx`](../../src/routes/_public/pricing.tsx) with [`PricingPage`](../../src/features/pricing/pricing-page.tsx) inside `_public.tsx` (`PublicLayout`, reusing `PublicNavbar` and `PublicFooter` once).

### Implemented Section Inventory (`03 · Pricing`)

1. **Plans & Pricing Intro + Connected Four-Plan Grid** ([`plans-section.tsx`](../../src/features/pricing/sections/plans-section.tsx)) — Single `billingPeriod` (`monthly` | `yearly`) state via F02 `SegmentedControl`, `Save 17%` yearly note, connected `Free` / `Starter` / `Pro` (`Featured`) / `Max` columns on desktop, two cards per row on tablet, and clean stacked cards on mobile (see the R14 section below for the approved prices).
2. **AI Usage Explanation** ([`usage-section.tsx`](../../src/features/pricing/sections/usage-section.tsx)) — Split explanation panel (`Usage` / `AI usage`, link to `/help`) plus 5 compact divider rows distinguishing `uses AI usage` vs `no AI usage`.
3. **Plan Comparison (`#compare-plans`)** ([`comparison-section.tsx`](../../src/features/pricing/sections/comparison-section.tsx)) — Semantic HTML `<table>` (`28%` label plus four `18%` plan columns) on tablet/desktop synchronized with `billingPeriod`, accessible `Check` + `sr-only` / undecided `—` (`Not decided yet`) cells, collapsible category groups, plus Mobile selectable plan summary cards (`Free` / `Starter` / `Pro` / `Max`) and readable two-column comparison rows.
4. **Extra AI Usage Split Panel** ([`extra-usage-section.tsx`](../../src/features/pricing/sections/extra-usage-section.tsx)) — Latest approved split layout (`More usage. Same plan.`) and illustrative usage consumption visualization (`Monthly allowance: 100 / 100 used` before `Extra usage: +50 available`, separated strictly from real tier entitlements).
5. **Pricing FAQ** ([`pricing-faq-section.tsx`](../../src/features/pricing/sections/pricing-faq-section.tsx)) — F02 `Accordion` covering 12 policy-aligned questions, including `"How does yearly billing work?"` (first question `"How does AI usage work?"` expanded initially; responsive multi-expand on tablet/desktop and single-expand on mobile) plus `/contact` link.
6. **Closing CTA Banner** ([`pricing-closing-section.tsx`](../../src/features/pricing/sections/pricing-closing-section.tsx)) — `"Try Specenter for free"` CTA linking to `/register`.

## FigCraft Sources & Resolved Conflicts

- **Primary FigCraft Frames (`design/figcraft/public.figcraft`):**
  - `7778` (`Pricing Desktop / Light`), `31381` (`Pricing Desktop / Dark`)
  - `8523` (`Pricing Yearly State / Light`), `32089` (`Pricing Yearly State / Dark`)
  - `8580` (`Pricing Tablet / Light`), `32146` (`Pricing Tablet / Dark`)
  - `9186` (`Pricing Mobile / Light`), `32714` (`Pricing Mobile / Dark`)
  - `7702` / `31305` (`Pricing Placeholder Notes`)
  - Extra usage refinement frames `41977`–`42132`
- **Resolved Source Conflicts:**
  - Replaced legacy TSX `"AI credits"` / `"Additional credit packs"` / `"Small/Medium/Large pack"` cards cleanly with the latest approved `"AI usage"`, `"Optional extra usage purchases"`, and `"More usage. Same plan."` split informational layout.
  - Corrected Mobile Figma node `9434`/`9446` (`"pending"`) on Manual editing & Artifact export rows to `"no AI usage"` per approved F05 policy and Desktop `8098`/`8112`.
  - Deduplicated copy-pasted FAQ layer artifacts present in FigCraft Tablet/Mobile nodes (`41505`, `41562`, `41619`, `41676`) into the clean 11-question inventory from `7778` with policy-consistent answers.
  - Preserved the then-undecided commercial numbers (monthly AI usage allowances, paid active-project limits, payment methods, rollover/expiration edge terms) strictly as placeholders (`$—`, `—`). R14 later fixed the plan prices and added `Starter`; the remaining undecided values are still shown as `—`.

## Shared Model & Downstream Contracts (F09, F19, F20, F23)

- **Shared Pricing Content:** [`src/features/pricing/pricing-content.ts`](../../src/features/pricing/pricing-content.ts) exports `PlanId`, `PLAN_ORDER`, `PLAN_CATALOG`, `PlanPricing`, `getPlanPriceView`, `isPlanId`, `YEARLY_SAVINGS_LABEL`, `AI_USAGE_OPERATIONS`, `COMPARISON_GROUPS`, `EXTRA_USAGE_ILLUSTRATION`, and `PRICING_FAQ_ITEMS`.
- **Landing Synchronization:** Updated [`src/features/landing/sections/pricing-preview-section.tsx`](../../src/features/landing/sections/pricing-preview-section.tsx) to consume `PLAN_ORDER`, `PLAN_CATALOG`, `getPlanPriceView`, and `saveSelectedPlanDraft` directly while keeping Landing's approved card layout distinct.
- **Plan Selection Handoff:** [`src/features/pricing/lib/plan-selection-handoff.ts`](../../src/features/pricing/lib/plan-selection-handoff.ts) persists `{ planId, billingPeriod, source, selectedAt }` in `sessionStorage` under key `specenter.selected-plan` (`saveSelectedPlanDraft` / `readSelectedPlanDraft` / `clearSelectedPlanDraft`) when clicking plan CTAs before navigating to `/register`.

## R14 — Approved Pricing Structure (Four Plans)

`Free → Starter → Pro → Max`, all priced in whole USD on the shared catalog (`PLAN_CATALOG[planId].pricing`):

| Plan    | Monthly | Annual payment | Effective monthly (display) |
| ------- | ------- | -------------- | --------------------------- |
| Free    | $0      | $0             | $0                          |
| Starter | $1      | $10            | $0.83                       |
| Pro     | $5      | $50            | $4.17                       |
| Max     | $10     | $100           | $8.33                       |

- Yearly is ten monthly payments for twelve months of access (≈16.7% off, displayed as `Save 17%`). `annual` is the exact payment; `effectiveMonthly` (`annual / 12`, rounded) is display-only and never used to reconstruct `annual`.
- `getPlanPriceView(planId, period)` is the single price-display source reused by the pricing cards, the comparison table, the Landing preview, the Plan & Billing plan-selection page, and the simulated checkout quote.
- Monthly and Yearly are billing cycles of the same plan: features are identical and the paid monthly AI usage allowance still resets each month, so a yearly purchase never grants twelve months of allowance up front (`PRICING_FAQ_ITEMS` `yearly-billing`).
- Broken placeholders (`$—`, `— Monthly AI usage`, `Up to — active projects`, `— active projects`) and the unfounded `Priority support queue` / `Email support` lines were removed. Undecided allowances and project limits are still rendered as `—` (`Not decided yet`), and no credit, project, or entitlement numbers were invented.
- The mock Plan & Billing prototype keeps its own three-plan universe (`BillingPlanId`: `free` / `pro` / `max`, `BILLING_PLAN_ORDER`) and reads names, descriptions, features, and prices from the shared catalog. `Starter` is deliberately absent from the mock subscription/checkout flow, which has no Starter allowance fixture, so Starter is entered through the existing `/register` handoff only.

## Verification & Deferred Scope

- Verified via `pnpm format`, `pnpm check` (`tsc --noEmit`, `oxlint`, `oxfmt --check`, `vitest run` including `tests/unit/pricing.test.tsx`), `pnpm build`, unaltered `.figcraft` SHA-256 hashes, and live browser preview on `/pricing`.
- Real checkout, Midtrans integration, authenticated plan management (`F19`/`F20`), and admin package administration (`F23`) remain intentionally unimplemented in F05.
- **R14 re-verification:** `pnpm typecheck` clean, `pnpm lint` reports only pre-existing warnings, `pnpm test` 57 files / 512 tests passed, and `/pricing` plus the Landing preview were checked in the browser at 1440 / 820 / 390 px in Light and Dark with no horizontal overflow. `pnpm format:check` currently flags 61 pre-existing files outside the pricing scope (`.firecrawl/`, `docs/prompts/`, `.agents/`, `.claude/`, `iniwoi.md`, `scripts/record-workspace.mjs`), so the repo-wide `pnpm check` is red for that unrelated reason; every file R14 touched is `oxfmt`-clean.
- R14 is frontend-only: no payment provider, subscription backend, credit-allocation engine, or billing database was added, and no credit, project, or entitlement numbers were invented.

# F05 Handoff — Pricing Page, Plan Comparison & Extra AI Usage

## Route & Implemented Sections

Replaced the F03 `/pricing` placeholder in [`src/routes/_public/pricing.tsx`](../../src/routes/_public/pricing.tsx) with [`PricingPage`](../../src/features/pricing/pricing-page.tsx) inside `_public.tsx` (`PublicLayout`, reusing `PublicNavbar` and `PublicFooter` once).

### Implemented Section Inventory (`03 · Pricing`)

1. **Plans & Pricing Intro + Connected 3-Column Plan Grid** ([`plans-section.tsx`](../../src/features/pricing/sections/plans-section.tsx)) — Single `billingPeriod` (`monthly` | `yearly`) state via F02 `SegmentedControl`, yearly placeholder note (`Pricing Yearly State / Light & Dark`), connected `Free` / `Pro` (`Featured`) / `Max` columns on tablet/desktop and clean stacked cards on mobile.
2. **AI Usage Explanation** ([`usage-section.tsx`](../../src/features/pricing/sections/usage-section.tsx)) — Split explanation panel (`Usage` / `AI usage`, link to `/help`) plus 5 compact divider rows distinguishing `uses AI usage` vs `no AI usage`.
3. **Plan Comparison (`#compare-plans`)** ([`comparison-section.tsx`](../../src/features/pricing/sections/comparison-section.tsx)) — Semantic HTML `<table>` (`34% / 22% / 22% / 22%`) on tablet/desktop synchronized with `billingPeriod`, accessible `Check` + `sr-only` / undecided `—` (`Not decided yet`) cells, collapsible category groups, plus Mobile selectable plan summary cards (`Free` / `Pro` / `Max`) and readable two-column comparison rows.
4. **Extra AI Usage Split Panel** ([`extra-usage-section.tsx`](../../src/features/pricing/sections/extra-usage-section.tsx)) — Latest approved split layout (`More usage. Same plan.`) and illustrative usage consumption visualization (`Monthly allowance: 100 / 100 used` before `Extra usage: +50 available`, separated strictly from real tier entitlements).
5. **Pricing FAQ** ([`pricing-faq-section.tsx`](../../src/features/pricing/sections/pricing-faq-section.tsx)) — F02 `Accordion` covering 11 policy-aligned questions (first question `"How does AI usage work?"` expanded initially; responsive multi-expand on tablet/desktop and single-expand on mobile) plus `/contact` link.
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
  - Preserved all undecided commercial numbers (`Pro` & `Max` prices, monthly AI usage allowances, paid active-project limits, yearly pricing, payment methods, rollover/expiration edge terms) strictly as placeholders (`$—`, `—`).

## Shared Model & Downstream Contracts (F09, F19, F20, F23)

- **Shared Pricing Content:** [`src/features/pricing/pricing-content.ts`](../../src/features/pricing/pricing-content.ts) exports `PLAN_ORDER`, `PLAN_CATALOG`, `PriceInformation` (`known` | `undecided`), `formatPlanPrice`, `AI_USAGE_OPERATIONS`, `COMPARISON_GROUPS`, `EXTRA_USAGE_ILLUSTRATION`, and `PRICING_FAQ_ITEMS`.
- **Landing Synchronization:** Updated [`src/features/landing/sections/pricing-preview-section.tsx`](../../src/features/landing/sections/pricing-preview-section.tsx) to consume `PLAN_ORDER`, `PLAN_CATALOG`, `formatPlanPrice`, and `saveSelectedPlanDraft` directly while keeping Landing's approved card layout distinct.
- **Plan Selection Handoff:** [`src/features/pricing/lib/plan-selection-handoff.ts`](../../src/features/pricing/lib/plan-selection-handoff.ts) persists `{ planId, billingPeriod, source, selectedAt }` in `sessionStorage` under key `specenter.selected-plan` (`saveSelectedPlanDraft` / `readSelectedPlanDraft` / `clearSelectedPlanDraft`) when clicking plan CTAs before navigating to `/register`.

## Verification & Deferred Scope

- Verified via `pnpm format`, `pnpm check` (`tsc --noEmit`, `oxlint`, `oxfmt --check`, `vitest run` including `tests/unit/pricing.test.tsx`), `pnpm build`, unaltered `.figcraft` SHA-256 hashes, and live browser preview on `/pricing`.
- Real checkout, Midtrans integration, authenticated plan management (`F19`/`F20`), and admin package administration (`F23`) remain intentionally unimplemented in F05.

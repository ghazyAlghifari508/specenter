# F04 Handoff — Landing Page & Interactive Product Demonstrations

## Delivered Scope

Replaced the F03 `/` homepage placeholder in [`src/routes/_public/index.tsx`](../../src/routes/_public/index.tsx) with the complete 11-section Specenter public landing experience (`src/features/landing/`), mounted cleanly inside `_public.tsx` (`PublicLayout`) so `PublicNavbar` and `PublicFooter` render once without duplication.

### File Inventory

- [`src/features/landing/landing-page.tsx`](../../src/features/landing/landing-page.tsx) — Full 11-section public landing composition
- [`src/features/landing/data/landing-content.ts`](../../src/features/landing/data/landing-content.ts) — Typed copy, demo chapters, workflow steps, coding-agent SVG mappings, technology categories, placeholder pricing tiers, and FAQ items
- [`src/features/landing/lib/idea-draft.ts`](../../src/features/landing/lib/idea-draft.ts) — Safe `sessionStorage` draft persistence helper (`specenter.pending-idea`)
- [`src/features/landing/lib/use-prefers-reduced-motion.ts`](../../src/features/landing/lib/use-prefers-reduced-motion.ts) — SSR-safe `prefers-reduced-motion` hook
- [`src/features/landing/lib/use-in-view.ts`](../../src/features/landing/lib/use-in-view.ts) — `IntersectionObserver` hook with automatic observer cleanup
- [`src/features/landing/components/idea-composer.tsx`](../../src/features/landing/components/idea-composer.tsx) — Reusable Idea Composer (`Hero` + `Closing`)
- [`src/features/landing/sections/`](../../src/features/landing/sections/) — Modular components for all 11 sections (`hero`, `product-demo`, `artifacts`, `workflow`, `revision`, `agent-handoff`, `technology`, `workspace`, `pricing-preview`, `faq`, `closing`)
- [`tests/unit/landing.test.tsx`](../../tests/unit/landing.test.tsx) — Vitest + JSDOM coverage for composer guards, draft handoff, demo stage controls, workflow steps, revision state machine, stack switching, placeholder pricing, FAQ accordion, and theme/reduced-motion behavior

## Contracts for Downstream Features

- **Onboarding Draft Handoff (`F09`):** `IdeaComposer` saves non-empty trimmed ideas via `savePendingIdeaDraft` (`sessionStorage` key `specenter.pending-idea` shaped as `{ idea: string, savedAt: string }`) and navigates via TanStack Router to `/register` with no URL query parameters. `F09` registration/onboarding can consume `readPendingIdeaDraft()` and `clearPendingIdeaDraft()`.
- **Landing Anchor IDs:** Preserves every F03 navbar and footer anchor ID from `LANDING_ANCHOR_IDS` (`#feature-canvas`, `#product-requirements`, `#acceptance-criteria`, `#task-canvas`, `#ai-editing`, `#tech-stack`, `#how-it-works`, `#faq`).
- **Pricing Preview Placeholders:** Uses `Free`, `Pro`, and `Max` with `$0`, `$--`, `--`, and `"Placeholder tier"` labels per `public.figcraft`; `F05` expands `/pricing` without contradicting Landing placeholder rules.

## Verification

- Verified `pnpm format`, `pnpm check` (TypeScript, ESLint, Vitest unit suite), and `pnpm build` (production bundle).
- Verified `design/figcraft/{public,user,admin}.figcraft` SHA-256 hashes remained unchanged and visually inspected `http://localhost:3000/` in live browser preview.

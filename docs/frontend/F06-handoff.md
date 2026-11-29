# F06 Handoff — Help Center, Documentation Navigation & Help Article

## Implemented Routes & Modules

Replaced both F03 placeholders inside `_public.tsx` (`PublicLayout`):

- [`src/routes/_public/help/index.tsx`](../../src/routes/_public/help/index.tsx) (`/help`) — Renders [`HelpCenterPage`](../../src/features/help/help-center-page.tsx)
- [`src/routes/_public/help/$slug.tsx`](../../src/routes/_public/help/$slug.tsx) (`/help/$slug`) — Renders [`HelpArticlePage`](../../src/features/help/help-article-page.tsx)

### Feature Architecture (`src/features/help/`)

- [`content/article-catalog.ts`](../../src/features/help/content/article-catalog.ts) — Single source of truth for the **6 topics** and **18 unique articles**, derived topic counts (`2 / 3 / 4 / 3 / 3 / 3`), featured guide alternate display labels (`Organize features in the Feature Canvas`, `Export your plan to AI coding tools`), F03 footer slug alias (`getting-started` → `create-your-first-project`), deduplicated substring search (`searchHelpArticles`), and adjacent article resolution.
- [`content/article-bodies.ts`](../../src/features/help/content/article-bodies.ts) — Sectioned article bodies aligned 1:1 with TOC anchors.
- **Help Center Components:** [`help-search.tsx`](../../src/features/help/components/help-search.tsx) (`Ctrl+K` / `Meta+K` focus, Arrow/Enter/Escape/outside dismiss, Clear control, empty & loading states), [`topic-grid.tsx`](../../src/features/help/components/topic-grid.tsx), [`featured-guides.tsx`](../../src/features/help/components/featured-guides.tsx) (default 2-col featured list + in-place category filtering with `"Show all featured guides"` reset), and [`contact-support-band.tsx`](../../src/features/help/components/contact-support-band.tsx) (`/contact`).
- **Help Article Components:** [`documentation-sidebar.tsx`](../../src/features/help/components/documentation-sidebar.tsx) (sticky 236px Desktop / 200px Tablet expandable navigation), [`table-of-contents.tsx`](../../src/features/help/components/table-of-contents.tsx) (sticky 184px Desktop `IntersectionObserver` active rail + collapsible Tablet/Mobile inline `"On this page"`), [`mobile-article-navigation.tsx`](../../src/features/help/components/mobile-article-navigation.tsx) (`"Browse articles"` inline disclosure closing on navigation), [`article-feedback.tsx`](../../src/features/help/components/article-feedback.tsx) (per-article `Yes` / `No` / `"Thank you for your feedback."`), and [`fintrack-illustrations.tsx`](../../src/features/help/components/fintrack-illustrations.tsx).

## FigCraft Source Coverage (20 Frames)

- `04 · Help Center` (`14529`): `14530` / `33210` (Desktop), `14781` / `33464` (Tablet), `15017` / `33707` (Mobile), `15245` / `33936` (Search & Category States).
- `05 · Help Article` (`15384`): `16290` / `34071` (Desktop), `16595` / `34379` (Tablet), `16872` / `34663` (Mobile), `17069` / `34861` (Documentation Navigation States), `17124` / `34916` (Article Feedback States), `17183` / `34975` (Design Notes).

## Content Classification & Replaceable Illustrations

- **Source-backed (`contentStatus: 'source-backed'`):** `"Create your first project"` (`create-your-first-project`), faithfully matching all 5 FigCraft Fintrack sections.
- **Provisional (`contentStatus: 'provisional'`):** 12 concise guides grounded in established F04/F05 capabilities and billing policies (`how-the-planning-workflow-works`, `answer-discovery-questions`, `choose-your-project-tech-stack`, `organize-features`, `understand-your-prd`, `write-acceptance-criteria`, `work-with-task-dependencies`, `export-your-plan`, `edit-specifications`, `revise-requirements-with-ai`, `review-document-versions`, `how-ai-usage-works`). Not final editorial copy.
- **Pending/Unavailable (`contentStatus: 'unavailable'`):** 5 entries whose authenticated UI flows belong to future tasks (`manage-your-subscription`, `get-help-with-billing`, `manage-your-saved-projects`, `get-help-with-account-access`, `archive-a-project`), rendered with honest pending notices and links to `/pricing` and `/contact`.
- **Replaceable Illustrations (`HelpArticleIllustration` in [`fintrack-illustrations.tsx`](../../src/features/help/components/fintrack-illustrations.tsx)):**
  - `PH-01`: New Project Composer preview (Section 1)
  - `PH-02`: Fintrack Feature Canvas preview (Section 4)
  - `PH-03`: Planning Artifacts Preview (`prd.md`, `acceptance-criteria.md`, `tasks/`, Section 5)

## Verification & Deferred Follow-Ups

- Verified via `pnpm format`, `pnpm check` (`tsc --noEmit`, `oxlint`, `oxfmt --check`, `vitest run`), `pnpm build`, unaltered `.figcraft` SHA-256 hashes, and live browser preview of `/help` and `/help/create-your-first-project`.
- Intentionally deferred to later tasks: `/contact` implementation (`F07`), final standalone `/404` experience (`F08`), Plan & Billing operational docs/links (`F19`–`F20`), live screenshot replacements for `PH-01`–`PH-03` after workspace tasks (`F10`–`F17`), and full cross-browser visual regression (`F26`).

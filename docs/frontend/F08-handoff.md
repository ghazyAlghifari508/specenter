# F08 — Legal Documents, Shared Legal Layout & Public 404 Handoff

## Scope Completed

Implemented Specenter's three provisional public legal documents (`/privacy`, `/terms`, `/refund`) sharing one responsive legal document layout, plus actual TanStack Router / Start not-found handling and the custom Public 404 experience (`10 · Legal` and `11 · 404 Page`).

## 1. Legal Pages & Shared Document Architecture

### Routes & Metadata

- [`src/routes/_public/privacy.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/_public/privacy.tsx) (`/privacy` -> `Privacy policy — Specenter`)
- [`src/routes/_public/terms.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/_public/terms.tsx) (`/terms` -> `Terms of service — Specenter`)
- [`src/routes/_public/refund.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/_public/refund.tsx) (`/refund` -> `Refund policy — Specenter`)

Footer Legal links in [`src/components/layout/public/public-navigation.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/components/layout/public/public-navigation.ts) resolve directly to `/privacy`, `/terms`, and `/refund`.

### Provisional Content Model (Formal Legal Review Required)

- [`src/features/legal/content/legal-types.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/content/legal-types.ts)
- [`src/features/legal/content/privacy.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/content/privacy.ts) (Sections 1–7 + unnumbered `Contact information`, preserving `Account information` and `Project content` subheadings and lists)
- [`src/features/legal/content/terms.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/content/terms.ts) (Sections 1–9 + `Contact information`; preserves confirmed F05 `Free, Pro, and Max` plans + optional one-time extra usage wording and greenfield planning scope)
- [`src/features/legal/content/refund.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/content/refund.ts) (Sections 1–6 + `Contact information`; distinguishes subscription payments, optional extra usage purchases, and duplicate/incorrect billing charges; includes semantic ordered list in Section 5)
- [`src/features/legal/content/legal-documents.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/content/legal-documents.ts) (`Privacy policy` -> `Terms of service` -> `Refund policy` canonical rail order)

> **Provisional Copy Warning:** All three legal pages render provisional prototype copy preserved verbatim from FigCraft (`Last updated —`, no fabricated dates, jurisdictions, retention windows, refund timelines, or legal email addresses). Formal legal review is required before production release. A concise, non-intrusive draft clarification appears at the bottom of the `Contact information` section.

### Shared Layout, Navigation & Table of Contents

- [`src/features/legal/components/legal-document-layout.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/components/legal-document-layout.tsx) (`LegalDocumentLayout`)
  - **Desktop (`lg+`):** `max-w-[1200px]` container with `200px` sticky left Legal navigation, `704px` reading column (`gap-12` = `48px`), and `200px` sticky right `On this page` TOC.
  - **Tablet (`md`):** Two-column layout (`200px` sticky left rail + `1fr` `456px` reading column) with `LegalInlineTableOfContents` collapsed above the article.
  - **Mobile (`< md`):** Fluid full-width stack (`MobileLegalNavigation` switcher + `LegalInlineTableOfContents` disclosure -> article).
- [`src/features/legal/components/legal-navigation.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/components/legal-navigation.tsx)
  - `LegalNavigation` derives `aria-current="page"` strictly from route document ID (`privacy`, `terms`, `refund`).
  - `MobileLegalNavigation` uses real router `<Link>` destinations inside a focus-restoring disclosure (`Escape` dismissal, outside pointer close, auto-close on navigation, no scroll lock).
- [`src/features/legal/components/legal-table-of-contents.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/legal/components/legal-table-of-contents.tsx)
  - Generated strictly from each document's rendered sections plus `Contact information` (preserving short TOC label `User content and AI outputs` in Terms section 4).
  - Coordinated via a single `useActiveLegalSection` hook using one `IntersectionObserver` + passive bottom-of-document scroll check (never pushing extra history entries and keyed per `document.id` so active state resets cleanly on route switches).

### Contact Support Integration

- Privacy Policy and Terms of Service `Contact support` links route to `/contact`.
- Refund Policy `Contact support` routes to `/contact?topic=billing`, reusing the F07 `Billing & usage` query-parameter preselection contract cleanly.

## 2. Public 404 & Router Not-Found Handling

### Router & SSR Integration

- [`src/routes/__root.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/__root.tsx): Configures `notFoundComponent` wrapped with `<PublicLayout><PublicNotFound /></PublicLayout>` so unmatched top-level routes render inside the shared public navbar and footer without placing public chrome into future workspace shells.
- [`src/routes/_public.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/_public.tsx): Configures `notFoundComponent: PublicNotFound` (without duplicating `<PublicLayout>`, because `_public` already renders `<PublicLayout>` around `<Outlet />` for child path mismatches like `/privacy/extra-segment`).
- [`src/routes/_public/help/$slug.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/_public/help/$slug.tsx): Checks `findHelpArticleBySlug(params.slug)` inside `loader` and throws `notFound()` when absent, rendering `PublicNotFound` cleanly inside `_public`'s `<PublicLayout>`.
- Runtime errors remain separate (no root/public error boundary masking exceptions as 404 responses).

### UI & Custom Illustration

- [`src/features/errors/public-not-found.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/errors/public-not-found.tsx): `ERROR 404` pill, `Page not found`, `The page you're looking for may have been moved or no longer exists.`, and recovery links `Back to home` (`/`) + `Help center` (`/help`) stacked on mobile and horizontal on Tablet/Desktop.
- [`src/features/errors/missing-document-illustration.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/errors/missing-document-illustration.tsx): Lightweight Light/Dark token-styled SVG reconstructing Desktop/Tablet (`380x240`, `22874`/`41242`) and Mobile (`350x204`, `22661`/`41028`) Missing Document Canvas scenes (single `<pattern>` dotted grid, orthogonal connectors, `Project` + `Document` nodes, dashed `4 4` `Missing node` slot, detached `File ?` node).
- **Optional Motion:** Implemented subtle CSS drift keyframes (`animate-missing-file-drift` in [`src/styles/app.css`](file:///c:/Coding/Web%20Development/saas/specenter/src/styles/app.css)) disabled automatically under `@media (prefers-reduced-motion: reduce)`.

## 3. Source Frame Coverage (`design/figcraft/public.figcraft`)

- **`10 · Legal` (Page `20426` — 28 frames):**
  - Privacy Policy Desktop/Tablet/Mobile Light & Dark (`20427`/`38987`, `20580`/`39143`, `20707`/`39277`)
  - Terms of Service Desktop/Tablet/Mobile Light & Dark (`20818`/`39388`, `20972`/`39545`, `21096`/`39676`)
  - Refund Policy Desktop/Tablet/Mobile Light & Dark (`21204`/`39784`, `21347`/`39930`, `21466`/`40056`)
  - Supporting references: Shared Legal Template (`21569`/`40159`), Legal Navigation Components (`21722`/`40315`), Table of Contents Components (`21742`/`40335`), Mobile Navigation States (`21753`/`40346`), Design Notes (`21798`/`40391`).
- **`11 · 404 Page` (Page `22047` — 10 frames):**
  - 404 Desktop/Tablet/Mobile Light & Dark (`22048`/`40405`, `22353`/`40713`, `22646`/`41013`)
  - Custom Illustration (`22874`/`41242`) & Reusable Components (`23096`/`41464`).

## 4. Verification & Deferred Work

- **Automated Checks:**
  - `pnpm format` & `pnpm format:check`: clean (`158` files).
  - `pnpm typecheck` (`tsc --noEmit`): 0 errors.
  - `pnpm lint` (`oxlint`): `0 warnings and 0 errors` (`134` files).
  - `pnpm test` (`vitest run`): `11 passed` test files, `49 passed` tests (including [`tests/unit/legal-and-404.test.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/tests/unit/legal-and-404.test.tsx)).
  - `pnpm build`: client & Nitro SSR production build succeeded.
- **SSR HTTP Response Verification (built `.output/server/index.mjs`):**
  - `/`, `/privacy`, `/terms`, `/refund`, `/help`, `/help/create-your-first-project`: `200` (`mains=1`, `footers=1`).
  - `/unknown-public-page`, `/help/unknown-article-slug`, `/privacy/extra-segment`: `404` (`Page not found`, `mains=1`, `footers=1`).
- **FigCraft SHA-256 Check:** Unchanged across `public.figcraft`, `user.figcraft`, and `admin.figcraft`.
- **Unverified Browser Behavior / Deferred:** Real viewport `IntersectionObserver` scroll-spy threshold behavior across long scrolls and multi-browser sticky positioning visuals remain reserved for **F26** QA; authentication/onboarding UI belongs to **F09**.

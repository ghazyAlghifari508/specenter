# F03 Handoff to F04

> F25 update: the temporary `route-placeholder.tsx` and every obsolete handoff boundary from F12–F19 were removed. See [`F25-handoff.md`](./F25-handoff.md).

## 1. Implemented Components & Layout Architecture

- **Application root (`src/routes/__root.tsx`):** Owns HTML document, self-hosted fonts, pre-hydration theme script, and `ThemeProvider`. Does **not** render public navigation or footer.
- **Public pathless layout (`src/routes/_public.tsx`):** Wraps all public marketing/support/legal routes in [`PublicLayout`](../../src/components/layout/public/public-layout.tsx) without adding a URL prefix (`/` remains `/`).
  - Standalone future routes (`/login`, `/register`, `/onboarding`, `/app/*`, `/admin/*`) sit outside `_public` so they never inherit public chrome.
- **Public shell components (`src/components/layout/public/`):**
  - [`public-container.tsx`](../../src/components/layout/public/public-container.tsx): `PublicContainer` (`20px` mobile / `40px` tablet / `64px` desktop margins with `max-w-[1216px]` centered content).
  - [`public-navigation.ts`](../../src/components/layout/public/public-navigation.ts): Typed navigation items, Landing anchor constants, Footer columns, and active-route matchers (`isPricingActive`, `isResourcesActive`, `isResourceItemActive`, `isFaqActive`).
  - [`public-navbar.tsx`](../../src/components/layout/public/public-navbar.tsx): Desktop & Tablet bar (`72px` / `68px`), Base UI `Popover`-backed `Product` (6-item 2-col panel + `How Specenter works`) and `Resources` (3-item panel) disclosures, `Pricing` and `FAQ` links, `ThemeIconToggle`, and `Log in` / `Get started` actions styled via `getButtonClassName`.
  - [`mobile-navigation.tsx`](../../src/components/layout/public/mobile-navigation.tsx): Anchored mobile disclosure panel (`< 768px`, `64px` header) with expandable `Product` & `Resources` sections, `Pricing`, `FAQ`, `Log in`, `Get started`, `Escape` focus restoration, auto-close on navigation, and viewport-change cleanup.
  - [`public-footer.tsx`](../../src/components/layout/public/public-footer.tsx): Persistently dark `#161616` footer across Light & Dark themes (inverse Brand Mark swaps `#FFFFFF` Light / `#1C1C1C` Dark), 5-column Desktop/Tablet top layout collapsing to Brand block + 2-column link grid on Mobile, bottom copyright row, non-navigational social placeholders, and `English` locale indicator.
  - [`route-placeholder.tsx`](../../src/components/layout/public/route-placeholder.tsx): Minimal temporary placeholder reused by confirmed destination routes.

---

## 2. Source Archive & Frame References

Derived from `design/figcraft/public.figcraft` (unchanged SHA-256 `F87CD3B980394EF21F94300E4F454F6B509EB084AFE36F090C42FABB0E0FB08A`):

- **`01 · Global Navigation` (20 frames):**
  - Light: `23224` (Desktop Default), `23248` (Desktop Product Dropdown), `23343` (Desktop Resources Dropdown), `23398` (Desktop Active States), `23445` (Tablet), `23500` (Mobile Closed), `23514` (Mobile Open), `23544` (Mobile Product Expanded), `23635` (Mobile Resources Expanded), `23692` (Component States).
  - Dark: `28567` (Desktop Default), `28591` (Desktop Product Dropdown), `28686` (Desktop Resources Dropdown), `28741` (Desktop Active States), `28788` (Tablet), `28843` (Mobile Closed), `28857` (Mobile Open), `28887` (Mobile Product Expanded), `28978` (Mobile Resources Expanded), `29035` (Component States).
- **Embedded Page Cross-Checks:**
  - Full Navbar & Footer shared across `02 · Landing`, `03 · Pricing`, `04 · Help Center` (`14531`/`14728`), `05 · Help Article` (`16291`/`16542`), `06 · Changelog` (`17469`/`17628`), `07 · Contact` (`18358`/`18460`), `10 · Legal` (`20428`/`20527` Light, `39089` Dark), and `11 · 404 Page` (`22049`/`22300`).
  - Standalone shell exceptions preserved for F09: `08 · Authentication` (`Auth Header` `23943` + `Auth Footer` `23970`) and `09 · Onboarding` (`Onboarding Header` `24713`).
  - Updated Footer links from pages `04`–`11` include `Refund policy` alongside `Privacy policy` and `Terms of service`.

---

## 3. Route Destination Contract & Temporary Placeholders

| Route         | Label / Trigger                             | Placeholder Owner                   | Status               |
| ------------- | ------------------------------------------- | ----------------------------------- | -------------------- |
| `/`           | Brand, `Overview`                           | `src/routes/_public/index.tsx`      | Temporary -> **F04** |
| `/pricing`    | `Pricing`                                   | `src/routes/_public/pricing.tsx`    | Temporary -> **F05** |
| `/help`       | `Help center`, `Documentation`              | `src/routes/_public/help/index.tsx` | Temporary -> **F06** |
| `/help/$slug` | `Getting started` (`/help/getting-started`) | `src/routes/_public/help/$slug.tsx` | Temporary -> **F06** |
| `/changelog`  | `Changelog`                                 | `src/routes/_public/changelog.tsx`  | Temporary -> **F07** |
| `/contact`    | `Contact`, `Feedback`                       | `src/routes/_public/contact.tsx`    | Temporary -> **F07** |
| `/privacy`    | `Privacy policy`                            | `src/routes/_public/privacy.tsx`    | Temporary -> **F08** |
| `/terms`      | `Terms of service`                          | `src/routes/_public/terms.tsx`      | Temporary -> **F08** |
| `/refund`     | `Refund policy`                             | `src/routes/_public/refund.tsx`     | Temporary -> **F08** |
| `/login`      | `Log in` (outside `_public`)                | `src/routes/login.tsx`              | Temporary -> **F09** |
| `/register`   | `Get started` (outside `_public`)           | `src/routes/register.tsx`           | Temporary -> **F09** |

---

## 4. Required Landing Page Anchor IDs (for F04)

F04 must assign matching `id` attributes on the Landing Page sections for these internal `PublicNavbar` / `PublicFooter` hash destinations:

- `#feature-canvas` (`Product` -> `Feature Canvas`, Footer `Feature planning`)
- `#product-requirements` (`Product` -> `Product requirements`, Footer `Product requirements`)
- `#acceptance-criteria` (`Product` -> `Acceptance criteria`, Footer `Acceptance criteria`)
- `#task-canvas` (`Product` -> `Task Canvas`, Footer `Task planning`)
- `#ai-editing` (`Product` -> `AI-assisted editing`)
- `#tech-stack` (`Product` -> `Tech stack selection`)
- `#how-it-works` (`Product` -> `How Specenter works`, Footer `About`)
- `#faq` (Navbar `FAQ`)

---

## 5. Unresolved Destinations & Non-Blocking Limitations

- **Unresolved external destinations (preserved visually, not invented):**
  - Footer social icons (`GitHub`, `Twitter`, `LinkedIn`) render as non-navigational monochrome vector icons until official Specenter social URLs are provided.
  - Footer `English` control renders as a static indicator until additional UI locales exist.
  - Footer `About` routes to `/#how-it-works` and Footer `Feedback` routes to `/contact` (which houses the `Product feedback` topic).
- **Non-blocking limitation:** Real multi-viewport visual regression and pointer/hover QA remain deferred to **F26**.

---

## 6. Verification & Constraints for F04–F09

- **Bundle isolation:** Public shell imports only Lucide icons, Base UI `Popover`, F02 `BrandMark`/`ThemeIconToggle`/`button.tsx`, and TanStack Router `<Link>` — zero canvas, editor, auth, DB, or payment imports.
- **Short/long page flow:** `PublicLayout` uses a `min-h-screen flex-col` normal document flow so `<PublicFooter />` rests cleanly at viewport bottom on short pages and scrolls naturally on long pages.
- **Verified checks:** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (`5` files / `19` tests), and `pnpm build` (see F03 completion report).

---

## 7. Next Task

- **Next task:** `F04` — Landing Page Implementation (`src/routes/_public/index.tsx`, replacing the `/` placeholder inside `_public` without recreating Navbar or Footer).

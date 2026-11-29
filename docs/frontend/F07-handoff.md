# F07 — Changelog, Release Timeline & Contact Page Handoff

## Scope Completed

Implemented the public **Changelog** (`/changelog`) and **Contact** (`/contact`) pages from `docs/spec/prompt.md` (`06 · Changelog` and `07 · Contact` FigCraft frames), integrated with the existing F01–F06 design tokens, Base UI components, Help Center routes, and PublicLayout shell.

## Routes & Feature Modules

### Changelog (`/changelog`)

- **Route:** [`src/routes/_public/changelog.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/_public/changelog.tsx)
  - Sets document head metadata (`Changelog — Specenter`, description) and renders `ChangelogPage`.
- **Feature Entry & Fixtures:**
  - [`src/features/changelog/changelog-page.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/changelog/changelog-page.tsx) — `ChangelogPage` (`initialReleases`, `loadOlderReleases` props for feed injection and pagination testing), filter bar (`All`, `Features`, `Improvements`, `Bug fixes`), timeline cards, F06 guide links, filtered/initial empty states, and synchronous-guard `Load older updates` button (`Loading older updates...` -> `All listed updates shown.`).
  - [`src/features/changelog/release-content.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/changelog/release-content.ts) — `CHANGELOG_FILTERS`, `CHANGELOG_RELEASES` (4 illustrative entries for Feature Canvas, Task Canvas dependencies, AI-assisted document diff review, and Workspace interaction improvements), `filterReleases`, and `getReleaseCategoryLabel`.
  - [`src/features/changelog/components/release-artwork.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/changelog/components/release-artwork.tsx) — `ChangelogReleaseArtwork` rendering static non-interactive previews for `CL-PH-01` (Feature Canvas), `CL-PH-02` (Task Canvas execution graph), and `CL-PH-03` (AI document diff with non-focusable `Discard` and `Apply` visual spans). `CL-PH-04` remains reference-only and is not rendered.
- **Documentation Link Mapping (F06 Help Center):**
  - Feature Canvas guide links to `/help/organize-features`.
  - Task Canvas guide links to `/help/work-with-task-dependencies`.

> Note: `November 2026`, `October 2026`, and `Version 0.x.x` (entries 1–3 only; omitted on entry 4) are illustrative prototype fixtures from FigCraft `17468`. Clicking `Load older updates` uses the injected or default async loader and transitions to `All listed updates shown.` when no older items exist rather than fabricating releases.

### Contact (`/contact` & `/contact?topic=feedback`)

- **Route:** [`src/routes/_public/contact.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/routes/_public/contact.tsx)
  - Validates optional `?topic=` query parameter via `parseContactTopicParam` and passes `initialTopic` into `ContactPage`.
- **Footer Navigation Wiring:**
  - [`src/components/layout/public/public-navigation.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/components/layout/public/public-navigation.ts) & [`src/components/layout/public/public-footer.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/components/layout/public/public-footer.tsx) — Footer `Feedback` link navigates to `/contact?topic=feedback`, preselecting `Product feedback`.
- **Feature Modules & Validation:**
  - [`src/features/contact/contact-page.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/contact/contact-page.tsx) — `ContactPage` coordinating desktop two-column layout (`392px` support options + `664px` form inside `1120px` max width), Tablet (`688px`), and Mobile stacked layout.
  - [`src/features/contact/components/support-options.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/contact/components/support-options.tsx) — `SupportOptions`: `Help center` (`/help`), `Billing questions` (`Select billing support` preselects `billing`), and `Product feedback` (`Share feedback` preselects `feedback`), preserving entered form values across clicks.
  - [`src/features/contact/components/contact-form.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/contact/components/contact-form.tsx) — `ContactForm` built with F02 `Field`, `Input` (updated with React 19 `ComponentPropsWithRef<'input'>`), `Select` (`@base-ui/react/select`), and `Textarea` (`ComponentPropsWithRef<'textarea'>`), security notice (`Do not include passwords, API keys, or payment card details.`), focus-on-first-invalid-field handling, and discriminated submission states (`idle`, `submitting` -> `Sending...`, `error` -> `Your message couldn't be sent. Please try again.` preserving all inputs, `success` -> `Message sent` + `Back to help center` & `Send another message`).
  - [`src/features/contact/contact-schema.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/features/contact/contact-schema.ts) — `CONTACT_TOPICS` (`general`, `technical`, `account`, `billing`, `feedback`), Zod `contactFormSchema` with exact field error messages (`Enter your name.`, `Enter a valid email address.`, `Select a topic.`, `Enter a subject.`, `Enter a message.`), `validateContactForm`, `validateContactField`, `parseContactTopicParam`, and `getTopicHelperGuidance` (`technical` bullet checklist, `billing` and `feedback` guidance notes, none for `general`/`account`).
- **Frontend Mock Submission Boundary:**
  - [`src/services/mock/contact.ts`](file:///c:/Coding/Web%20Development/saas/specenter/src/services/mock/contact.ts) — Async `submitContactMessage` (`ContactSubmissionService`) resolving `{ ok: true }` after a short delay with zero network requests, storage writes, or raw form-value logging. Replace with the real `POST /api/...` transport in backend integration phases while preserving the `ContactSubmissionResult` contract (`{ ok: true } | { ok: false; reason: 'submission-failed' }`).

## Verification

- **Unit Tests Added:**
  - [`tests/unit/changelog.test.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/tests/unit/changelog.test.tsx) (7 tests): shell landmarks & 4 default entries, category filtering & reset, filtered empty state + `View all`, initial empty state, `Load older updates` concurrency/dedupe/exhausted state, F06 Help Center guide links + non-interactive `CL-PH-03`, and theme toggle preservation.
  - [`tests/unit/contact.test.tsx`](file:///c:/Coding/Web%20Development/saas/specenter/tests/unit/contact.test.tsx) (5 tests): Zod validation & `?topic=` parser, PublicLayout + support options + Footer `Feedback` link preselection, `?topic=feedback` & support button topic switches preserving text inputs, full validation/focus/submitting/error/retry/success/reset lifecycle, and Light/Dark theme persistence.
- **Checks Executed:**
  - `pnpm format`, `pnpm check` (`tsc --noEmit`, `oxlint` 0 warnings / 0 errors, `oxfmt --check`, `vitest run`: 10 files / 45 tests passing), and `pnpm build` (client + SSR bundle).

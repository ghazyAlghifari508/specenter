# F18 — Account Settings, Profile, OAuth Identity & Shared Settings Shell

> F25 update: the temporary `plan-billing-placeholder.tsx` was removed; `/settings/billing` renders the real billing surface. See [`F25-handoff.md`](./F25-handoff.md).

Status: implemented. Automated type, lint, format, unit, and production-build checks pass. Browser/device QA remains F26.

## Routes and shared shell

- `/settings/account` → `AccountSettingsPage` (`src/features/account-settings/components/account-settings-page.tsx`).
- `/settings/billing` → temporary F19 boundary (`src/features/billing/plan-billing-placeholder.tsx`).
- `/settings` redirects to `/settings/account`; the established `/billing` route redirects to `/settings/billing` so existing F12/F13 links keep working.
- `src/routes/_user/settings.tsx` is the shared layout route; both destinations render inside `SettingsLayout` (`src/components/layout/settings/settings-layout.tsx`).
- Shell chrome: 52px `SettingsTopbar`, 240px `SettingsSidebar` on desktop, 51px horizontal navigation on tablet, 79px Settings navigation block on mobile. Every navigation link derives `aria-current` from the router pathname.
- The shell owns chrome, scrolling, and responsive navigation only. Each route owns its content column: Account uses `max-w-[740px]`; the billing boundary uses `max-w-[920px]`.
- Back to projects is `Link to="/app"` and therefore passes through the same dirty-form blocker as every other internal navigation.
- `AccountDropdown` (`src/components/layout/user/account-dropdown.tsx`) is reused by the Dashboard sidebar and workspace rail. Account settings now navigates to `/settings/account`, Plan & billing to `/settings/billing`; Help center, Appearance, and the F09 `signOut()` logout remain unchanged.

## FigCraft references inspected

Source: `design/figcraft/user.figcraft`, page `45531` ("09 · Account Settings"), 30 top-level frames (15 Light + 15 Dark).

| Frame                         | Light |  Dark |
| ----------------------------- | ----: | ----: |
| Desktop Settings Layout       | 45532 | 64155 |
| Dashboard Account Dropdown    | 45605 | 64228 |
| Default Google Account        | 45695 | 64318 |
| Default GitHub Account        | 45768 | 64391 |
| Edited Profile                | 45835 | 64458 |
| Profile Management States     | 45909 | 64531 |
| Form Validation & Save States | 45962 | 64584 |
| Sign-in Information           | 46017 | 64639 |
| Account Deletion Confirmation | 46044 | 64665 |
| Account Deletion States       | 46133 | 64754 |
| Account Loading               | 46182 | 64803 |
| Account Unavailable           | 46213 | 64834 |
| Account Tablet                | 46242 | 64862 |
| Account Mobile                | 46303 | 64923 |
| Delete Account Mobile         | 46354 | 64974 |

Components inspected: `45449` Settings Topbar, `45459` Active Navigation Item, `45465` Settings Sidebar, `45476` Mobile Settings Navigation, `45483` Profile Avatars, `45486` Profile Avatar / Photo, `45491` Google Provider Row, `45504` GitHub Provider Row, `45516` Account Deletion Dialog. Exact characters, radii, padding, gaps, typography, fills, stroke opacities, and dark counterparts were read from the archive. Visual/pixel verification is not claimed.

## Canonical account identity and profile

- The F09 mock session remains the single account store (`specenter.mock-session.v1`). `MockSessionUser` gained optional F18 fields: `avatar`, `providerAccountId`, `providerUsername`, `profileUpdatedAt`, `profileRevision`. Older sessions still hydrate; missing identities are derived on read.
- `AccountProfile` (`src/schemas/account.ts`) is the derived read model: stable `id`, `fullName`, read-only `email`, `avatar`, `signInProvider`, `providerAccountId`, `providerUsername`, `providerDisplayIdentifier`, `updatedAt`, monotonic `revision`.
- Sign-in fixtures now carry explicit provider identities: Google display identifier is the provider email; GitHub display identifier is `alex.rivera` (the existing fixture email local part, not a fabricated `users.noreply.github.com` address). Legacy GitHub sessions derive the same username from their stored email local part.
- Editing a name changes only `displayName`/`fullName`; stable id, provider fields, project ownership, subscription metadata, and appearance are untouched. Mutation requests cannot include an email field.
- `getAccountInitials` (`src/lib/account-identity.ts`) handles NFC Unicode, one-character single-component names, first + final meaningful components for multi-part names, and returns `null` when no usable character exists (neutral `User` icon).
- Profile persistence is written through `src/services/mock/session-storage.ts`; the session store owns committed state. `useAccountProfileQuery` is a narrow TanStack Query read model (`['account-profile', id]`, infinite stale time) synchronized after saves. No second identity store exists.
- Shared surfaces (Dashboard account control/dropdown, workspace rail/dropdown, Account Settings) read the same committed account and update without reload.

## Profile form, validation, and saves

- Fields: Full name (editable) and Email address (`readOnly`, provider-managed, helper copy). No additional profile fields.
- Name policy: NFC + trim surrounding whitespace, reject whitespace-only and control characters, accept Unicode and single-word names, preserve case, technical maximum 80 Unicode code points.
- Dirty state compares normalized name plus staged avatar/removal against the committed profile. Trim-only edits are not dirty. Save is actually disabled for unchanged, invalid, saving, photo-preparing, or unloaded-account states.
- Save flow: `useProfileForm` → `useMockSessionStore.updateAccountProfile` → `mockAccountService.updateProfile` → persisted session. The service validates name/avatar, checks account id + `profileUpdatedAt` + `profileRevision`, rejects stale revisions, and reports storage failure. The store re-checks account identity after the await and only then updates committed state.
- Duplicate saves are blocked by an in-flight account-id guard and disabled form controls. Stale account switches, logout, and deletion reject the pending save before commit.
- Success: committed profile, query cache, avatar, and shared displays update; `Profile updated` toast lasts 5s; dirty state clears. Failure: draft, pending avatar, dirty state, and previous committed profile stay intact; `Couldn't update your profile.` appears inline and as an error toast; Save remains retryable.
- Appearance changes do not remount the form; theme switching preserves name draft and photo preview.

## Photos

- Native `<input type="file">`; accepted formats JPEG/JPG, PNG, WebP.
- Validation reads the real file signature (JPEG `FF D8 FF`, PNG signature, `RIFF…WEBP`) in addition to the declared MIME type. Empty files, unsupported types, declared/signature mismatches, oversized sources (>8 MB), undecodable data, and oversized prepared output are rejected.
- Preparation decodes the image (`createImageBitmap`, `Image` + object-URL fallback), preserves aspect ratio, scales the longest edge to 256px, draws to canvas, and encodes WebP with PNG fallback. Output is a bounded `data:image/...;base64` reference (≤1,500,000 chars, ≤1.2 MB estimated bytes) — never a temporary object URL. The fallback decode URL is revoked on load or error.
- Staged policy: selecting a file only shows a preview (actual filename + `Ready to apply` after successful decode). Cancel preserves the previous draft/committed avatar and the name draft. Apply photo writes the validated image into the draft and closes the preview. Save changes commits name and avatar together. No remote upload exists.
- Remove clears the draft avatar, shows initials, marks the form dirty, and leaves the committed photo recoverable until Save. Since mock accounts have no provider-hosted image, `avatar: null` is the intentional-removal representation; no OAuth image is restored.
- Failure states: `Unsupported file type. Choose a JPG, PNG, or WebP image.` for unsupported content; `Couldn't prepare that photo. Your previous photo was kept.` for decode/preparation/storage-size failure (adapted from the source "upload" wording because no upload occurs). The previous valid avatar and other form values remain.
- Persistence failure keeps the previous committed profile and reports failure; success is never shown when the write failed. A saved avatar survives ordinary reload because it is part of the canonical persisted account record.

## Sign-in methods

- One provider row derived from the current account, never both by default. Desktop: 36px provider mark box, provider name, identity, `Connected` pill, 520px max width. Mobile: provider name + `—` + identity (middle dot replaced for ZERO DOTS) with the pill protected from overlap; identities use `break-all` and `min-w-0` so long addresses never create page-level horizontal scroll.
- No linking, unlinking, provider switching, OAuth request, or fake connection test. `Connected` describes the established mock sign-in-provider association only.

## Unsaved changes

- TanStack Router `useBlocker({ withResolver: true, enableBeforeUnload })` protects Back to projects, Settings navigation, Help Center/logout paths when reachable, and browser history. No warning appears for an unchanged form.
- Approved dialog: `Unsaved changes` / `You have changes that haven't been saved.` / `Discard changes` / `Keep editing`.
- Discard resets the draft to the committed profile, clears preview/photo errors, and proceeds to the originally requested destination. Keep editing cancels navigation, preserves draft/validation/photo state, and refocuses the Full name input.
- A save in flight disables Discard; a successful save proceeds with a navigation that was already blocked. Logout ends the session before navigation, so the blocker correctly does not trap a signed-out page.
- Native beforeunload protection is enabled only while dirty. It cannot replace browser reload/tab-close UI.

## Account deletion (simulated)

- Compact Delete account section with explicit local-prototype clarification; opening the dialog deletes nothing. No global danger-zone card, illustration, or cloud-deletion claim.
- Typed confirmation is exactly `DELETE`, case-sensitive. The field starts empty on every open (placeholder only), invalid input shows `Type DELETE to confirm.`, keyboard submit follows the same validation, and the destructive button is truly disabled until valid. Cancel/close preserves all data.
- Active-subscription notice reads the typed F18 integration contract (`src/features/account-settings/domain/subscription.ts`, key `specenter.mock-account-subscriptions.v1`). It appears only for `status: 'active'` with Pro/Max; free/no/canceled/past-due do not show it. Continue always proceeds to typed confirmation. Manage in Plan & billing closes the dialog and navigates to `/settings/billing` (dirty navigation still goes through the unsaved dialog).
- Deletion service (`src/services/mock/account.ts`): validates account id and confirmation, removes exactly that owner's entry from `specenter.mock-projects.v2` in one write, then removes the mock session. If session removal fails, the previous project store is restored. Corrupt/unreadable project storage aborts without broad cleanup. `localStorage.clear()` is never used.
- In progress: `Deleting account...` + disabled `Deleting...`, close/Cancel/backdrop dismissal disabled. Failure: source message `Couldn't delete your account. Your account and projects are unchanged.` with `Try again`; the typed confirmation is revalidated. Partial rollback failure uses truthful alternate wording.
- Success: session ends through the existing `signOut()`, account/project queries are removed, a scoped `Prototype account deleted` toast explains that no Google/GitHub account was affected, and navigation goes to `/login` (existing F09 destination).
- Obsolete profile saves cannot recreate a deleted account: the service checks persisted account identity after its await, and the store re-checks in-memory identity/revision.

## Loading, unavailable, responsive, theme

- Account data is retrieved through the mock account service. Loading keeps the Settings topbar/navigation and Account heading, with a skeleton matching avatar/field/provider geometry. Failure shows `Couldn't load your account.` / `Check your connection and try loading your account information again.` / `Try again`; Try again calls `refetch()` and never fabricates data.
- Missing/invalid sessions are not reported as deleted. `_user` retains F09 redirect/onboarding recovery; the read service distinguishes `missing-session`, `invalid-session`, and `unavailable`.
- Desktop 1440 reference: 52px topbar, 240px sidebar, 48px horizontal/36px top main padding, centered 740px column, 24px section gap, 460px fields, 72px avatar, 520px provider row.
- Tablet 768: horizontal 51px navigation, 36px/32px content padding, 480px field cap.
- Mobile 390: 52px topbar, 79px Settings navigation, 16px/20px padding, 16px section gap, 22px page title, stacked photo controls, 358px natural-width content, natural vertical scrolling (deletion remains reachable).
- Light/Dark use existing semantic tokens and the F02 `ThemeProvider`; dark counterparts were inspected for surfaces, borders, active nav, avatars, inputs, provider rows, dialog, notice, failure, and skeleton. No account-specific theme store.

## Source conflicts and minimal resolutions

- Artboards show an enabled accent Save changes for Unchanged and Invalid Name; the prompt requires a genuinely disabled button, so actual `disabled` states are used for unchanged/invalid/saving.
- Mobile provider artboard uses `·`; rendered as `—` under ZERO DOTS. Functional `Saving...`/`Deleting...` text punctuation is retained.
- F18's representative Dashboard dropdown omits Appearance; the approved F10 Appearance submenu is preserved rather than removed.
- Mobile photo buttons are stacked as in the source; desktop remains horizontal.
- F18 reference Dashboard sidebar is 256px while the Settings sidebar is 240px; the existing Dashboard was not rebuilt.
- Page title sizes are responsive (22/26/28) per the three artboards rather than fixed to the desktop 28px.
- The source avatar photo placeholder is a shape study, not a user photograph; fixtures start with initials until the user selects a local image.

## F19 handoff contracts

- Reuse `SettingsLayout`; do not duplicate topbar/sidebar. Billing owns its inner content width (current placeholder uses 920px).
- `/settings/billing` is the canonical destination; `/billing` redirects for compatibility.
- `AccountSubscription` + `readAccountSubscription`/`writeMockAccountSubscription`/`hasActivePaidSubscription` and `specenter.mock-account-subscriptions.v1` are the minimal read contract. F18 never activates, cancels, renews, charges, or otherwise mutates billing.
- Account operations consume no AI usage and show no upgrade prompts.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean (0 warnings, 0 errors).
- `pnpm format:check` — clean.
- `pnpm test` — 37 files / 238 tests passed. New coverage: `tests/unit/account-settings-domain.test.ts` (24 tests) and `tests/unit/account-settings-ui.test.tsx` (18 tests) cover canonical identity, Unicode/whitespace names, dirty detection, provider variants, photo signature policy, avatar persistence/reload/removal, storage failures, duplicate/stale/obsolete saves, scoped deletion and rollback, confirmation policy, subscription notice, loading/recovery, unsaved navigation, theme preservation, and shared-dropdown updates.
- `pnpm build` — client, SSR, and Nitro build pass.
- Browser smoke check (not a full F26 QA campaign): Chrome at 1600/1440 desktop in light and dark, plus 390×844 mobile emulation. Verified 52px topbar, 240px sidebar, 740px column, 460px fields, 72px avatar, 43px mobile provider row, 388px unsaved dialog, 460px deletion dialog (358px mobile), active-subscription notice, disabled destructive treatment, and mobile navigation. No pixel-perfect or physical-device claim is made.
- Vitest `maxWorkers` is capped at 8 because the Tiptap PRD/AC suites exceed their default 5s per-test budget when all 37 jsdom files start simultaneously; assertions and timeouts were not changed. One pre-existing F11 resume assertion was changed from fixed timer ticks to polling for the actual analysis result.
- FigCraft archives were not modified (`design/figcraft/*.figcraft` checksums unchanged). No dependencies were added or upgraded.

## Genuine limitations / F26 browser cases

- No real OAuth, Better Auth database session, provider unlinking, token revocation, remote avatar upload, cloud storage, account-deletion API, payment, subscription mutation, or Midtrans request exists.
- Mock accounts have no provider-hosted avatar, so the model does not need a separate "intentionally removed provider image" flag. The mock session schema also requires a valid provider email, so the missing-email branch cannot occur with current fixtures and no fabricated fallback is used.
- Project-scoped auxiliary localStorage records (CLI connection, implementation-handoff-opened, export preference) are keyed by non-unique project IDs, so deletion leaves them untouched to avoid cross-account destruction. They contain no project content.
- A populated F19 subscription read-model entry is not deleted by F18; F19 owns its lifecycle. The deterministic mock provider also recreates the same fixture account/projects if the user explicitly signs in again after deletion; this is a prototype identity limitation, not automatic replacement.
- No live cross-tab profile synchronization (the read model refreshes on mount/save); concurrent-edit detection relies on persisted revision and reports a reload-required stale state.
- Actual image decoding/encoding, native file picker, JPEG/PNG/WebP handling, photo restoration after reload, long-email wrapping, mobile keyboard/dialog scrolling, focus trapping/restoration, browser back/reload prompts beforeunload behavior, responsive Settings navigation, light/dark switching, and real isolated deletion remain browser QA for F26.
- No pixel-perfect parity or physical-device claim is made.

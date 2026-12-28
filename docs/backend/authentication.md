# Specenter — Authentication & Account Development

Implemented authentication and application-account foundation (P03). This document describes what the code actually does today; it is not a design proposal.

## Overview

```text
Browser
  → Better Auth client (src/lib/auth-client.ts)            OAuth start / sign-out
  → /api/auth/* catch-all route (src/routes/api/auth.$.ts)
  → Better Auth handler (src/server/auth/index.ts)          identity, OAuth accounts, sessions
  → Drizzle adapter → PostgreSQL (user, session, account, verification)

Application account
  → server functions (src/services/auth-functions.ts)       client-callable transport
  → account lifecycle (src/server/account-lifecycle.ts)     identity from the session cookie only
  → accounts, onboarding_preferences (src/db/schema/account.ts)
```

## Better Auth configuration

Source: `src/server/auth/index.ts`.

- Better Auth version: `better-auth ^1.7.28` with `@better-auth/drizzle-adapter ^1.7.30`.
- Database: the existing PostgreSQL pool and Drizzle instance (`getDatabase()` from `src/db`).
- Adapter: `drizzleAdapter(db, { provider: 'pg', schema: { user, session, account, verification } })`.
- Cookies: `tanstackStartCookies()` plugin, so Better Auth sets and reads its session cookie through TanStack Start responses.
- `trustedOrigins`: an explicit list built from `BETTER_AUTH_URL` and `APP_URL`. No wildcard.
- `account.accountLinking.enabled = false`: signing in with a second provider on an existing email returns Better Auth's `account not linked` error instead of silently attaching that provider to the user (an account-takeover path).
- Session policy: `expiresIn` 7 days, `updateAge` 1 day, `freshAge` 5 minutes.
- `user.additionalFields.providerUsername`: captured from the verified provider profile (`mapProfileToUser` for GitHub `login`); `input: false`, so clients cannot write it.

Required server environment (`src/server/env.ts`, validated on demand, never at startup):

| Variable                                    | Purpose                                    |
| ------------------------------------------- | ------------------------------------------ |
| `DATABASE_URL`                              | PostgreSQL connection                      |
| `BETTER_AUTH_SECRET`                        | Cookie/session signing secret (≥ 32 chars) |
| `BETTER_AUTH_URL`                           | Public origin of the auth endpoint         |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth                               |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth                               |
| `APP_URL`                                   | Optional; second trusted origin            |

Secrets are server-only. Only `VITE_*` values reach the client (`src/lib/env.ts`).

## Authentication route

`src/routes/api/auth.$.ts` is a catch-all API route. Its `server.handlers.ANY` delegates to `getAuthHandler()` for every Better Auth endpoint under `/api/auth/*`: OAuth initiation, provider callbacks, session retrieval, and sign-out.

## Supported OAuth providers

Google and GitHub only. No email/password, magic links, passkeys, MFA, or additional providers.

- Initiation: `betterAuthService.signInWithProvider` (`src/services/auth-client-adapter.ts`) calls `authClient.signIn.social` with `disableRedirect: true`, then hands the browser to the returned URL.
- Callback URL: `/auth/complete?redirect=…` (sanitized internal path) or `/login?error=1`.
- Callback handling: Better Auth completes the exchange on the server, creates or updates the identity, and issues the session cookie. The `/auth/complete` server route (`src/routes/auth.complete.tsx` → `src/server/auth/post-auth.ts`) then reads the validated session and canonical onboarding status, and redirects directly to `/app`, the preserved internal destination, or onboarding with that destination. The sign-in form is never rendered on a successful callback.

## Session ownership

- The Better Auth session cookie is the only authentication authority.
- Client UI state (`src/stores/session.ts`) is a projection: `initializing → unauthenticated | authenticated` via `applySnapshot`, which is fed by the server snapshot. It can never authenticate a request.
- Server code resolves identity per request with `getSessionFromRequest(request)`. No browser-supplied id is trusted.
- Sign-out (`useSignOut`) calls `authClient.signOut()`, clears the TanStack Query cache, and clears the store.

## Server function transport

`src/services/auth-functions.ts` holds the `createServerFn` definitions used by the browser:

| Function               | Purpose                            |
| ---------------------- | ---------------------------------- |
| `fetchSessionSnapshot` | Current session snapshot or `null` |
| `fetchAccountProfile`  | Client-safe account profile        |
| `saveAccountProfileFn` | Profile update (name and avatar)   |
| `commitOnboardingFn`   | Persist onboarding completion/skip |
| `fetchAdminAccessFn`   | Server-resolved admin access state |

It lives outside `src/server/` because import protection denies `src/server/**` to client bundles; it contains no server logic. Each handler dynamically imports `src/server/account-lifecycle.ts`, so the implementation is stripped from the client bundle.

## Application account identity

- `accounts` (plural) is Specenter's application profile. `account` (singular) is Better Auth's OAuth provider link.
- `accounts.user_id → user.id` (one-to-one, unique, cascade delete). `accounts.id` is a separate UUID used as the stable application identity for future domain ownership (e.g. projects).
- Account initialization is idempotent: a row is ensured for the authenticated user on demand.
- `accounts.is_admin` is the server-authoritative administrative flag (D14). It is outside the writable profile set.

## Onboarding persistence

- `onboarding_preferences` stores committed preferences as JSONB, one row per account.
- `accounts.onboarding_status` holds `not-started | in-progress | completed | skipped`.
- Completion is reported only after the database write succeeds (`commitOnboardingFn` → `persistOnboardingCompletion`); a failure returns `{ ok: false, reason }` and leaves prior state intact.

## Account service behavior

- Read: derived from the canonical account and Better Auth identity; excludes OAuth tokens and session records.
- Write: only `fullName` and `avatar`, scoped to the account derived from the session, with optimistic concurrency on `revision`.
- Deletion is explicitly unavailable in the UI until project and billing data ownership is resolved. It is not reported as functional.
- Provider email and provider identity are read-only.

## Administrative authorization

- Access is decided on the server from `accounts.is_admin` and the effective account restriction (`requireAdminActor` → `allowed | denied | unauthenticated` for the UI boundary).
- Every administrative server function re-reads the persisted flag and restriction; a stale session snapshot, role label or browser-supplied identity grants nothing.
- `VITE_MOCK_ADMIN_ACCOUNT_IDS` is no longer used.
- New accounts default to `is_admin = false`.
- Provisioning uses the operator-only CLI `pnpm admin grant|revoke|list|bootstrap` (see [administration.md](administration.md)). It never creates a default administrator, and revocation refuses to remove the final usable administrator.
- Deployment bootstrap reads the server-only `ADMIN_EMAILS` allow-list: exact, verified email addresses promoted through the same canonical provisioning path at the administrative authorization boundary. Removing an address never revokes access; revocation stays an explicit audited operator action. A malformed value fails closed.
- **Organizational policy is still unresolved (UD08).** The technical mechanism exists; who should be an administrator beyond the configured owner remains a product decision.

## Authentication error handling

- Better Auth error codes are mapped to existing UI outcomes (`resolveAuthErrorOutcome`, `AUTH_ERROR_MESSAGES`).
- Server functions return explicit result unions instead of thrown RPC errors, so stale writes and missing sessions stay distinguishable.
- Invalid, expired, or missing sessions resolve to `null`; protected routes redirect to `/login`.

## Local verification workflow

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
node scripts/verify-db.mjs   # database boundary, requires DATABASE_URL
```

## Manual OAuth verification

External consent cannot be automated in this phase. To verify Google or GitHub sign-in manually:

1. Set real `GOOGLE_*` / `GITHUB_*` credentials and `BETTER_AUTH_SECRET` in `.env.local`.
2. Run `pnpm dev` and open `http://localhost:3002/login`.
3. Complete the provider consent screen.
4. Confirm the callback transitions directly to `/app` (or the preserved destination/onboarding) without flashing the sign-in form, and the session survives a refresh.
5. Confirm sign-out returns to `/login` and the session no longer resolves.

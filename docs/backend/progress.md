# Specenter — Full-Stack Migration Progress

## Current State

| Field                  | Value                                                              |
| ---------------------- | ------------------------------------------------------------------ |
| Current branch         | `fullstack`                                                        |
| Baseline commit        | `5617043`                                                          |
| Latest completed phase | P03 (implementation; see limitations)                              |
| Current phase          | P03 (completion)                                                   |
| Next phase             | P04                                                                |
| Outstanding blockers   | None technical; manual OAuth consent verification pending          |
| Pending decisions      | See `decisions.md` (UD01–UD09; UD08 admin provisioning unresolved) |

## Phase History

| Phase | Status                       | Branch      | SHA           |
| ----- | ---------------------------- | ----------- | ------------- |
| P00   | ✅ Complete                  | `fullstack` | `bc149fe`     |
| P01   | ✅ Complete                  | `fullstack` | `5617043`     |
| P02   | ✅ Complete                  | `fullstack` | (see commits) |
| P03   | ✅ Complete (implementation) | `fullstack` | (see commits) |

## Branch Summary

| Branch      | Purpose                    | Last Updated |
| ----------- | -------------------------- | ------------ |
| `main`      | Stable integrated baseline | P00          |
| `prototype` | Frontend prototyping       | P00          |
| `fullstack` | Full-stack migration work  | Active       |

## P03 Summary

Implemented the real authentication and application-account foundation:

- Better Auth 1.7.x with Google and GitHub OAuth, mounted at `/api/auth/*`.
- PostgreSQL/Drizzle persistence: Better Auth tables (`user`, `session`, `account`, `verification`) plus application tables (`accounts`, `onboarding_preferences`), migration `drizzle/0000_flimsy_salo.sql`.
- Server-authoritative session retrieval for protected routes; the client session store is a projection of the server snapshot.
- Account profile read/update with revision checks; onboarding preferences persisted atomically.
- Admin authorization from `accounts.is_admin` (server-side only).

## Completed Migration Responsibilities

- M01 Auth, M02 Session, M04 Account, M20 Onboarding (see `migration-matrix.md`). The corresponding mock modules were removed.

## Verification Results

- Typecheck: PASS
- Lint: PASS
- Format: PASS
- Unit tests: 1099 pass, 1 fail (`tests/unit/billing-ui.test.tsx` F19 usage-dialog copy assertion; pre-existing, unrelated to P03)
- Integration tests: PASS (`tests/unit/database-integration.test.ts`, 8 tests against PostgreSQL)
- Production build: PASS
- Server-only boundary: PASS (build succeeds; client bundles exclude `src/server/**`, `src/db/**`, `better-auth`, `pg`, `drizzle-orm`)
- PostgreSQL connectivity: PASS (`node scripts/verify-db.mjs`, 10 checks)
- Migration applied and verified against the configured database
- No automated browser QA performed

## Remaining Limitations

- Account deletion is unavailable until project/billing ownership exists (D29).
- Admin role provisioning is unresolved (UD08); no user-facing way to grant admin.
- Google/GitHub OAuth consent flow requires manual verification with configured credentials.
- Project data remains in the mock/localStorage layer until P04.
- Playwright E2E specs still seed the legacy mock-session localStorage key; they need Better Auth authentication before they can run again. Not run in P03 (excluded by instruction).

## Manual Verification Requirements

1. Run `pnpm dev`.
2. Click "Sign in with Google" and complete consent; confirm return to the app with a persisted session.
3. Repeat for GitHub.
4. Confirm sign-out returns to `/login` and the session no longer resolves.

## Unresolved User Decisions

- UD08 (admin role provisioning) remains unresolved; the secure boundary is implemented.
- UD01–UD07, UD09 unchanged.

## Key Artifacts

| Document              | Path                               |
| --------------------- | ---------------------------------- |
| Repository Audit      | `docs/backend/repository-audit.md` |
| Migration Matrix      | `docs/backend/migration-matrix.md` |
| Architecture Baseline | `docs/backend/architecture.md`     |
| Data Model            | `docs/backend/data-model.md`       |
| Workflows             | `docs/backend/workflows.md`        |
| Decisions             | `docs/backend/decisions.md`        |
| Roadmap               | `docs/backend/roadmap.md`          |
| Database              | `docs/backend/database.md`         |
| Authentication        | `docs/backend/authentication.md`   |
| Progress              | `docs/backend/progress.md`         |
| P00 Handoff           | `docs/backend/phases/P00.md`       |
| P01 Handoff           | `docs/backend/phases/P01.md`       |
| P02 Handoff           | `docs/backend/phases/P02.md`       |
| P03 Handoff           | `docs/backend/phases/P03.md`       |

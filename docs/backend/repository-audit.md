# P00 — Repository Audit

## Verified Repository Baseline

| Field                          | Value                                            |
| ------------------------------ | ------------------------------------------------ |
| Repository                     | `https://github.com/ghazyAlghifari508/specenter` |
| Local HEAD (main)              | `bc149fe`                                        |
| Remote main SHA                | `bc149fe` (pushed)                               |
| Active branch (P00 completion) | `fullstack`                                      |

## Branch Structure

| Branch      | Local SHA | Remote SHA | Status                          |
| ----------- | --------- | ---------- | ------------------------------- |
| `main`      | `bc149fe` | `bc149fe`  | Published, 1 ahead of original  |
| `prototype` | `bc149fe` | `bc149fe`  | Published from baseline         |
| `fullstack` | `bc149fe` | `bc149fe`  | Published from baseline, active |

All three permanent branches exist locally and on `origin`. No branches were overwritten.

## Working Tree Condition

- Branch `main` was 1 commit ahead of `origin/main` (the Sentry preservation commit).
- 1 uncommitted tracked file: `docs/prompts/p1.md` (the P00 instruction file itself).
- No staged changes.
- No untracked files.
- One additional local branch: `ghazyalghifari508/greeting` (unrelated, preserved).

## Preserved Sentry Changes

- **Files inspected:** `src/server/monitoring/sentry.ts`, `vite.config.ts`
- **Changes preserved:** Yes. Committed as `bc149fe`.
- **Verification:** Typecheck passes after a minor type fix in the `dsn()` fallback. Lint and format clean.
- **Summary of changes:**
  - Added Nitro import.meta.env fallback path in `dsn()`.
  - Dev environment: `tracesSampleRate: 1.0`, environment tagged `development`.
  - Production: `tracesSampleRate: 0.1`.
  - `vite.config.ts` loads `SENTRY_DSN` from `.env` files into `process.env` for Nitro's auto-init.
  - No credentials exposed. No duplicate initialization. No client bundle contamination.
- **Remaining monitoring considerations:** The `tracesSampleRate: 1.0` in development will produce many traces if Sentry DSN is set locally. Intended for testing; user should reduce to `0.1` when not actively debugging Sentry.

## Actual Technology Stack

| Technology     | Status                      | Evidence                                                             |
| -------------- | --------------------------- | -------------------------------------------------------------------- |
| TanStack Start | Active and integrated       | Route tree, SSR setup, `app.config.ts`                               |
| React 19       | Active and integrated       | `react`, `react-dom`                                                 |
| TypeScript 7   | Active and integrated       | `tsconfig.json`, `tsc --noEmit`                                      |
| Node.js 24     | Active and integrated       | `engines` in `package.json`                                          |
| pnpm 11        | Active and integrated       | `packageManager`, lockfile                                           |
| TanStack Query | Active and integrated       | Query client in router, SSR query integration                        |
| Zustand        | Active and integrated       | `src/stores/mock-session.ts`                                         |
| Zod 4          | Active and integrated       | Schema validation across all contracts                               |
| PostgreSQL     | Installed but dormant       | `pg`, `drizzle-orm` in deps, `src/db/` boundary                      |
| Drizzle ORM    | Installed but dormant       | `drizzle-orm`, `drizzle-kit` in deps, config present                 |
| Better Auth    | Installed but dormant       | `better-auth` in deps, `src/server/auth/` boundary                   |
| Vercel AI SDK  | Installed but dormant       | `ai`, `@ai-sdk/openai-compatible` in deps, `src/server/ai/` boundary |
| 9Router        | Configured but dormant      | `NINE_ROUTER_*` env vars in `.env.example`                           |
| pg-boss        | Installed but dormant       | `pg-boss` in deps, `worker/` boundary                                |
| Midtrans       | Installed but dormant       | `midtrans-client` in deps, `src/server/payment/` boundary            |
| Pino           | Installed but dormant       | `pino` in deps, `src/server/logger.ts`                               |
| Sentry         | Installed, partially active | `@sentry/tanstackstart-react`, dormant without DSN                   |
| Caddy          | Planned but not installed   | Mentioned in architecture docs                                       |
| OGL            | Active and integrated       | 3D landing page illustrations                                        |
| XYFlow         | Active and integrated       | Feature and Task canvases                                            |
| TipTap         | Active and integrated       | PRD document editor                                                  |
| Dagre / ELK    | Active and integrated       | Graph layout engines                                                 |
| Tailwind CSS 4 | Active and integrated       | `@tailwindcss/vite`, tokens                                          |

## Application Surface Inventory

### Public Application (11 routes)

- Landing (`/`) — Rich animated landing with illustrations, comparison, sections
- Pricing (`/pricing`) — Pricing matrix
- Changelog (`/changelog`)
- Help (`/help`, `/help/$slug`) — Help documentation with sidebar
- Contact (`/contact`)
- Legal: Privacy (`/privacy`), Terms (`/terms`), Refund (`/refund`)
- Error pages

### Authentication & Account

- Login (`/login`) — Mock Google/GitHub provider buttons
- Register (`/register`)
- Onboarding (`/onboarding`) — 3-step flow
- Settings (`/settings`, `/settings/account`)
- Mock session store (Zustand + localStorage)
- Mock auth service returning fixture users

### Project Management

- Dashboard (`/app`) — Project list, archived projects (`/app/archived`)
- Project creation (`/projects/new`) — Idea composer with adaptive discovery
- Project routes under `/$projectId/`

### Discovery & Tech Stack

- Discovery (`/$projectId/discovery`) — Adaptive Q&A flow
- Tech Stack (`/$projectId/tech-stack`) — Category-based recommendation + selection
- Discovery workspace (`/$projectId/workspace/discovery`)
- Tech stack workspace (`/$projectId/workspace/tech-stack`)

### Feature Canvas

- Features (`/$projectId/features`) — Node-based graph canvas
- Features workspace (`/$projectId/workspace/features`)

### PRD & Acceptance Criteria

- PRD (`/$projectId/prd`) — Rich document editor with version history, compare, restore
- AC (`/$projectId/ac`) — Acceptance criteria document with adaptive content

### Design & Wireframe

- Design (`/$projectId/design`) — Screen-based design canvas, inline editing, assistant
- Sitemap and Wireframe domains present

### Build Workspace

- Tasks (`/$projectId/tasks`) — Task canvas with Map, Board, and Phases views
- Implementation (`/$projectId/implement`) — Handoff tracking
- Export (`/$projectId/export`)

### Workspace Assistant

- Composer integration across PRD, AC, Design, and Tasks workspaces
- Conversation state, generation metadata, proposals

### Billing & Plans

- Billing settings (`/settings/billing`) — Plan management, history, checkout
- Pricing modal, usage dialogs, payment methods
- Subscription lifecycle: free, pro, max plans

### Administration

- Admin routes under `/admin/`
  - Overview dashboard
  - User management
  - Subscription management
  - Transaction management
  - Plan/package configuration
  - AI operations monitoring
  - System health
  - Audit logs
- Mock data with localStorage persistence

## Baseline Verification Results

| Command      | Result           | Details                                                                                                                            |
| ------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck    | PASS             | `tsc --noEmit` exits 0                                                                                                             |
| Lint         | PASS (warnings)  | Oxlint passes, React Compiler warnings only (pre-existing)                                                                         |
| Format check | PASS             | After `pnpm format` ran                                                                                                            |
| Tests        | 107 pass, 1 fail | Pre-existing failure: `billing-ui.test.tsx` — usage dialog text mismatch (fixture/assertion drift, not regression from this audit) |
| Build        | NOT RUN          | Skipped per P00 scope (build is not a baseline quality check required by P00 criteria)                                             |

The 1 pre-existing test failure in `billing-ui.test.tsx` ("opens the shared usage dialog from an insufficient-usage boundary") is a fixture/assertion mismatch: the test expects a `'paid'` recovery path description but the `pro-active` seed produces an `'expired'` recovery dialog. This is unrelated to any P00 change.

## Confirmed Findings

- All frontend prototype surfaces are extensive and well-implemented.
- Service interfaces are cleanly separated from mock implementations.
- Domain logic lives in features/domain rather than services.
- localStorage persistence under versioned keys for session, projects, billing, admin.
- No real database, AI, auth, or payment integration exists.
- Import protection enforces server/client boundaries at build time.
- The `docs/architecture/` directory contains a solid architecture overview.

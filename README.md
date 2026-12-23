# Specenter

Greenfield-only AI-assisted software planning and specification SaaS.

The application is a modular monolith: TanStack Start (React 19 + TanStack Router/Query) on
the web side, PostgreSQL + Drizzle for canonical persistence, Better Auth for authentication,
9Router for AI generation, a separate pg-boss worker for durable execution, and Midtrans for
payments.

## Local Development Prerequisites

- **Node.js:** 24 LTS (`>=24.15.0 <25.0.0`, verified on `v24.20.0`)
- **Package Manager:** `pnpm` (`11.17.0` via the `packageManager` field)
- **PostgreSQL:** 17+ reachable through `DATABASE_URL` for database-backed features
- Docker is **not** required for local development.

## Getting Started

```bash
pnpm install
cp .env.example .env.local   # fill in DATABASE_URL, BETTER_AUTH_*, OAuth, 9Router, ...
pnpm db:migrate             # apply the committed migration chain
pnpm dev                    # web on http://localhost:3000
pnpm worker                 # separate process for durable AI execution (second terminal)
```

Optional integrations (Midtrans, Sentry, contact delivery) stay disabled and are reported
honestly until configured. See [`.env.example`](.env.example) and
[`docs/backend/deployment.md`](docs/backend/deployment.md).

## Scripts

| Script            | Purpose                                                           |
| ----------------- | ----------------------------------------------------------------- |
| `pnpm dev`        | Start Vite + TanStack Start development server                    |
| `pnpm build`      | Build client, SSR, and Nitro `node-server` output into `.output/` |
| `pnpm start`      | Start production Nitro server (`node .output/server/index.mjs`)   |
| `pnpm worker`     | Run the standalone durable-execution worker                       |
| `pnpm admin`      | Operator-only administrator provisioning CLI                      |
| `pnpm typecheck`  | Run TypeScript type checking (`tsc --noEmit`)                     |
| `pnpm lint`       | Run Oxlint across repository source files                         |
| `pnpm format`     | Format source files with Oxfmt                                    |
| `pnpm test`       | Run Vitest unit/integration tests once                            |
| `pnpm test:e2e`   | Run Playwright end-to-end tests                                   |
| `pnpm check`      | Run `typecheck`, `lint`, `format:check`, and `test`               |
| `pnpm db:migrate` | Apply committed migrations                                        |
| `pnpm db:check`   | Verify schema/migration consistency                               |
| `pnpm db:verify`  | Introspect the database through Drizzle                           |
| `pnpm db:backup`  | Create a PostgreSQL logical backup (`backups/`)                   |
| `pnpm db:restore` | Restore a backup into an explicitly supplied target database      |
| `pnpm db:drill`   | Execute the disposable backup/restore drill                       |

## Health Endpoints

| Path          | Purpose                                                       |
| ------------- | ------------------------------------------------------------- |
| `/api/health` | Liveness only: the process can answer                         |
| `/api/ready`  | Readiness: valid runtime configuration and reachable database |

Responses are intentionally minimal. Detailed operational health is available only through
authorized administrative read models.

## Documentation

- [`docs/backend/architecture.md`](docs/backend/architecture.md) — system architecture
- [`docs/backend/deployment.md`](docs/backend/deployment.md) — production deployment and rollback
- [`docs/backend/security.md`](docs/backend/security.md) — security boundaries and headers
- [`docs/backend/operations.md`](docs/backend/operations.md) — monitoring and worker operations
- [`docs/backend/backup-restore.md`](docs/backend/backup-restore.md) — backup and restoration
- [`docs/backend/release-readiness.md`](docs/backend/release-readiness.md) — release gate matrix
- [`docs/backend/manual-verification.md`](docs/backend/manual-verification.md) — cumulative manual checklist
- [`AGENTS.md`](AGENTS.md) — engineering contract for AI coding agents

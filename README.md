# Specenter

Greenfield-only AI-assisted software planning and specification SaaS.

## Local Development Prerequisites

- **Node.js:** 24 LTS (`>=24.15.0 <25.0.0`, verified on `v24.20.0`)
- **Package Manager:** `pnpm` (`11.17.0` via `packageManager` field)
- **OS:** Windows-compatible native workflow (no Docker, WSL, PostgreSQL, or Caddy required during frontend phases)

## Getting Started

```bash
pnpm install
pnpm dev
```

The development server runs at `http://localhost:3000`. All backend and monitoring environment variables are optional and dormant during the frontend prototype phase (`F01`–`F26`).

## Scripts

| Script              | Purpose                                                           |
| ------------------- | ----------------------------------------------------------------- |
| `pnpm dev`          | Start Vite + TanStack Start development server                    |
| `pnpm build`        | Build client, SSR, and Nitro `node-server` output into `.output/` |
| `pnpm start`        | Start production Nitro server (`node .output/server/index.mjs`)   |
| `pnpm typecheck`    | Run TypeScript type checking (`tsc --noEmit`)                     |
| `pnpm lint`         | Run Oxlint across repository source files                         |
| `pnpm lint:fix`     | Run Oxlint with auto-fix                                          |
| `pnpm format`       | Format source files with Oxfmt                                    |
| `pnpm format:check` | Verify formatting with Oxfmt                                      |
| `pnpm test`         | Run Vitest unit tests once                                        |
| `pnpm test:watch`   | Run Vitest in watch mode                                          |
| `pnpm test:e2e`     | Run Playwright end-to-end tests (infrastructure prepared for F26) |
| `pnpm check`        | Run `typecheck`, `lint`, `format:check`, and `test`               |

## Current Implementation Boundary (F01)

- **Active now:** TanStack Start + React 19 + TanStack Router + TanStack Query SSR integration, Tailwind CSS v4, self-hosted Geist & Geist Mono fonts, Oxlint/Oxfmt, Vitest, Playwright setup, and dormant infrastructure/CI templates.
- **Deferred (F02–F26):** FigCraft design system extraction and all functional frontend prototype surfaces (`public`, `user`, `admin`) backed by typed client-side mocks.
- **Deferred (Backend Phase):** PostgreSQL database schemas/migrations, Better Auth authentication, Vercel AI SDK + 9Router endpoints, `pg-boss` durable worker, Midtrans payments, and live Sentry telemetry.

## Environment Configuration

See [`.env.example`](.env.example) for the full list of optional public (`VITE_*`) and deferred server/infrastructure variables. No `.env` file is required to run `pnpm dev` or `pnpm build`.

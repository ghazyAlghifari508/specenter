# Implementation Boundaries

## 1. Active Now (F01)

- TanStack Start + TanStack Router + TanStack Query SSR shell (`src/router.tsx`, `src/server.ts`, `src/routes/__root.tsx`, `src/routes/index.tsx`)
- Self-hosted Geist Variable & Geist Mono Variable + Tailwind CSS v4 (`src/styles/app.css`)
- Client-safe public environment parsing (`src/lib/env.ts`) and lazy-loaded dormant client Sentry hook (`src/lib/monitoring/sentry.ts`)
- Build-time `importProtection` (`vite.config.ts`) blocking server/db/worker imports from client bundles
- Quality & test foundation (`oxlint`, `oxfmt`, `vitest`, `playwright.config.ts`, `.github/workflows/ci.yml`)

## 2. Prepared but Dormant

- `src/server/env.ts`: On-demand Zod server env parser (does not execute on startup)
- `src/server/logger.ts`: Pino logger factory (not invoked automatically)
- `src/server/monitoring/sentry.ts`: Server Sentry init guarded on `SENTRY_DSN`
- `src/db/index.ts` & `drizzle.config.ts`: Drizzle ORM + `node-postgres` boundary (`./src/db/schema/index.ts` intentionally absent until backend phase)
- `src/server/auth/index.ts`, `src/server/ai/index.ts`, `src/server/payment/midtrans.ts`: Server-only module boundaries (`@tanstack/react-start/server-only`)
- `worker/README.md`: Dedicated `pg-boss` worker boundary
- `infrastructure/`: `Dockerfile`, `compose.yml`, `Caddyfile` templates

## 3. Explicitly Deferred

- **F02:** FigCraft token/asset extraction (`design/figcraft/*.figcraft` and `docs/spec/`), Base UI styled design system (`src/components/ui/`), and public/user/admin layout shells.
- **F03–F26:** Interactive frontend prototype flows backed by typed client-side mock services (`src/services/mock/`), feature modules (`src/features/`), domain Zod schemas (`src/schemas/`), Zustand stores (`src/stores/`), lazy-loaded React Flow / ELK Web Worker / Dagre canvases, and Tiptap PRD editor.
- **Backend Phase:** PostgreSQL schemas and migrations, Better Auth routes/tables, AI SDK SSE routes, `pg-boss` durable worker execution, and Midtrans checkout/webhooks.

## 4. Future Mock Service Convention (F02–F26)

```text
Route / Feature Component -> Feature Hook (TanStack Query) -> Typed Service Interface (src/services/) -> Client-Side Mock Implementation (src/services/mock/)
```

Mock services must run completely in the browser/SSR prototype without requiring HTTP servers, databases, or external API keys.

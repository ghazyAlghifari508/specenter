# Specenter Architecture Overview

## 1. Architectural Pattern

Specenter follows an **Integrated Full-Stack Modular Monolith + Dedicated Durable Worker** architecture inside a single repository:

- **Web Process (`TanStack Start` + `React` + `Nitro` on `Node.js 24 LTS`):** Owns SSR, client-side routing, future server functions/API routes, and direct SSE streaming for interactive AI conversations.
- **Dedicated Worker (`worker/` on `Node.js 24 LTS` + `pg-boss`):** Reserved within the same repository to share PostgreSQL and domain modules without becoming a separate microservice or repository. Deferred until the backend phase.
- **Relational Store & Queue (`PostgreSQL` via `Drizzle ORM` + `node-postgres`):** Reserved for application data, AI usage accounting, and `pg-boss` job queues.

## 2. Application Surfaces

The routing and UI architecture supports three distinct future surfaces derived from the immutable FigCraft source files (`design/figcraft/`):

1. **Public application** (`public.figcraft`): Landing, Pricing, Help center, Changelog, Contact, Legal, Authentication.
2. **Authenticated user application** (`user.figcraft`): Dashboard, Projects, Planning workspace (Discovery, Stack selection, Feature Canvas, PRD, Acceptance Criteria, Tasks, Implementation handoff/tracking, Export), Account settings, Billing.
3. **Admin application** (`admin.figcraft`): Overview, Users, Subscriptions, Transactions, Plans, Operational tools.

## 3. Server / Client Isolation

Import boundaries are enforced at build time by TanStack Start's `importProtection` (`behavior: 'error'`) in `vite.config.ts` and `@tanstack/react-start/server-only` marker imports:

- Browser bundles cannot import `pg`, `drizzle-orm`, `drizzle-kit`, `pg-boss`, `better-auth`, `pino`, `midtrans-client`, `ai`, `@ai-sdk/openai-compatible`, or files under `src/server/`, `src/db/`, or `worker/`.
- TanStack Query creates a fresh `QueryClient` per router instance in `src/router.tsx` via `setupRouterSsrQueryIntegration` so SSR requests never share client cache state.

## 4. Lazy-Loading & Bundle Strategy

- **Public routes** must never eagerly import `@xyflow/react`, `elkjs`, `@dagrejs/dagre`, `@tiptap/*`, workspace stores, or admin modules.
- **Feature & Task Canvases** (`F11`–`F16`) will load `@xyflow/react`, `elkjs` (inside a Web Worker), and `@dagrejs/dagre` dynamically on workspace routes only.
- **Document Editor** (`@tiptap/*`) will load only on PRD editing routes.
- **Static prerendering:** Public marketing routes can adopt TanStack Start's `prerender` option in F02+ once public routes exist; left disabled in F01 so the minimal dynamic shell builds cleanly without route crawling side effects.
- **Client Sentry:** Dynamically imported in `src/lib/monitoring/sentry.ts` only when `VITE_SENTRY_DSN` is non-empty, keeping initial public JS chunks free of monitoring overhead when dormant.

## 5. Target Production Topology

`infrastructure/` prepares the future self-hosted Linux VPS deployment templates:

```text
Internet / Browser -> Caddy (TLS + SSE flush_interval -1) -> TanStack Start Web Process (Nitro node-server, port 3000) -> PostgreSQL (internal network) <- Dedicated Node.js Worker (deferred)
```

- **Logging & Monitoring:** Pino (`src/server/logger.ts`, server-only) and Sentry (`@sentry/tanstackstart-react`, dormant without DSN); Uptime Kuma and R2/B2 off-site backups remain external operational services.

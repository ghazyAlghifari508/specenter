# Dependency Baseline & Verification Record

- **Verification Date:** 2026-11-29
- **Runtime:** Node.js `v24.20.0` (LTS), pnpm `11.17.0`
- **Context7 MCP Status:** Verified live (`resolve-library-id` and `query-docs` succeeded against TanStack Start, Better Auth, Sentry, Tiptap, Oxc/Oxlint/Oxfmt, Drizzle ORM, Vercel AI SDK, Vitest, Playwright, pnpm, and Caddy documentation).
- **Supply-Chain Policy (`pnpm-workspace.yaml`):** `minimumReleaseAge: 1440` (24h), `trustPolicy: no-downgrade`, `strictDepBuilds: true`, `allowBuilds: { esbuild: true }` (inspected and permitted solely for Vite/Vitest/Drizzle native binary placement).

## Selected Versions

### Core Application Stack

| Package / Technology               | Research Baseline | Latest Stable   | Selected Version     | Verification Source          | Selection Reason                                                                                |
| ---------------------------------- | ----------------- | --------------- | -------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `typescript`                       | `6.0.3`           | `7.0.2`         | `^7.0.2` (`7.0.2`)   | npm registry, `tsc --noEmit` | Latest stable release (>4 months old); verified passing with full dependency graph              |
| `react` / `react-dom`              | `19.3.1`          | `19.3.1`        | `^19.3.1` (`19.3.1`) | npm registry                 | Matches research baseline and latest stable                                                     |
| `@tanstack/react-start`            | `1.169.7`         | `1.170.0`       | `1.169.7`            | npm registry, Context7       | `1.170.0` was published <24h before verification; `1.169.7` satisfies `minimumReleaseAge: 1440` |
| `@tanstack/react-router`           | `1.170.46`        | `1.170.46`      | `1.170.46`           | npm registry, Context7       | Exact dependency of `@tanstack/react-start@1.169.7`                                             |
| `@tanstack/react-router-ssr-query` | —                 | `1.167.3`       | `1.167.3`            | npm registry, Context7       | Official SSR Query integration for TanStack Start                                               |
| `vite`                             | `8.4.0`           | `8.4.0`         | `^8.4.0` (`8.4.0`)   | npm registry, Context7       | Latest stable; native `resolve.tsconfigPaths: true` removes need for `vite-tsconfig-paths`      |
| `rolldown`                         | `1.3.4`           | `1.3.4`         | `1.3.4` (transitive) | `pnpm why rolldown`          | Framework-managed by `vite@8.4.0` and `@tanstack/start-plugin-core@1.172.0`                     |
| `nitro`                            | `3.0.261103-rc`   | `3.0.261103-rc` | `3.0.261103-rc`      | npm registry, Context7       | Official `nitro/vite` integration (`latest` tag is still `-rc`; exact pin)                      |

### Styling, Fonts & UI

| Package / Technology                        | Research Baseline | Latest Stable | Selected Version     | Verification Source              | Selection Reason                                                                                                                   |
| ------------------------------------------- | ----------------- | ------------- | -------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `tailwindcss` / `@tailwindcss/vite`         | `4.3.5`           | `4.3.5`       | `^4.3.5` (`4.3.5`)   | npm registry, Context7           | Official Tailwind v4 Vite plugin integration                                                                                       |
| `@base-ui/react`                            | `1.9.0`           | `1.9.0`       | `^1.9.0` (`1.9.0`)   | npm registry                     | Latest stable headless primitives                                                                                                  |
| `@fontsource-variable/geist` & `geist-mono` | `geist@1.9.2`     | `5.3.0`       | `^5.3.0` (`5.3.0`)   | npm registry, `node_modules` CSS | `geist@1.9.2` targets Next.js (`peerDep next>=13.2.0`); Fontsource Variable ships self-hosted `.woff2` (100–900) natively for Vite |
| `lucide-react`                              | `1.82.0`          | `1.83.0`      | `^1.82.0` (`1.82.0`) | npm registry                     | `1.83.0` was published <24h before verification; `1.82.0` satisfies `minimumReleaseAge: 1440`                                      |

### State, Canvas & Document Editor

| Package / Technology                                                                                                | Research Baseline | Latest Stable | Selected Version       | Verification Source    | Selection Reason                                                |
| ------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------- | ---------------------- | ---------------------- | --------------------------------------------------------------- |
| `@tanstack/react-query`                                                                                             | `5.108.4`         | `5.108.4`     | `^5.108.4` (`5.108.4`) | npm registry, Context7 | Latest stable; integrates with `setupRouterSsrQueryIntegration` |
| `zustand`                                                                                                           | `5.1.0`           | `5.1.0`       | `^5.1.0` (`5.1.0`)     | npm registry           | Latest stable                                                   |
| `zod`                                                                                                               | `4.6.7`           | `4.6.7`       | `^4.6.7` (`4.6.7`)     | npm registry           | Latest stable                                                   |
| `@xyflow/react`                                                                                                     | `13.0.3`          | `13.0.3`      | `^13.0.3` (`13.0.3`)   | npm registry           | Latest stable (lazy-loaded on workspace routes in F11+)         |
| `elkjs`                                                                                                             | `0.12.2`          | `0.12.2`      | `^0.12.2` (`0.12.2`)   | npm registry           | Latest stable (for future Web Worker graph layout)              |
| `@dagrejs/dagre`                                                                                                    | `3.1.4`           | `3.1.4`       | `^3.1.4` (`3.1.4`)     | npm registry           | Latest stable (for future Task DAG layout)                      |
| `@tiptap/react`, `@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/markdown`, `@tiptap/extension-table` | `3.35.1`          | `3.35.1`      | `3.35.1` (exact)       | npm registry, Context7 | Exact pin across Tiptap family per peer dependency requirements |

### Dormant Backend, Auth, AI, Payment & Monitoring

| Package / Technology                         | Research Baseline      | Latest Stable        | Selected Version       | Verification Source    | Selection Reason                                                                          |
| -------------------------------------------- | ---------------------- | -------------------- | ---------------------- | ---------------------- | ----------------------------------------------------------------------------------------- |
| `drizzle-orm` / `drizzle-kit`                | `0.45.4` / compatible  | `0.45.4` / `0.31.11` | `^0.45.4` / `^0.31.11` | npm registry, Context7 | Latest stable `0.x` line; `drizzle-kit` `0.31.11` satisfies `better-auth` peer deps       |
| `pg` / `@types/pg`                           | `8.23.1`               | `8.23.1`             | `^8.23.1` (`8.23.1`)   | npm registry           | Official PostgreSQL driver                                                                |
| `pg-boss`                                    | `12.40.0`              | `12.40.0`            | `^12.40.0` (`12.40.0`) | npm registry           | Latest stable; worker deferred                                                            |
| `better-auth`                                | `1.7.28`               | `1.7.29`             | `^1.7.28` (`1.7.28`)   | npm registry, Context7 | `1.7.29` <24h old; verified `tanstackStartCookies` export in `better-auth/tanstack-start` |
| `ai` / `@ai-sdk/openai-compatible`           | `7.0.183` / compatible | `7.0.184` / `3.0.96` | `^7.0.184` / `^3.0.96` | npm registry, Context7 | Latest stable releases (>24h old)                                                         |
| `midtrans-client` / `@types/midtrans-client` | —                      | `1.4.3` / `1.4.0`    | `^1.4.3` / `^1.4.0`    | npm registry           | Official Midtrans Node.js SDK (`midtrans/midtrans-nodejs-client`), dormant in F01         |
| `pino`                                       | `10.4.0`               | `10.4.0`             | `^10.4.0` (`10.4.0`)   | npm registry           | Latest stable server-side logger                                                          |
| `@sentry/tanstackstart-react`                | —                      | `11.20.0`            | `11.20.0`              | npm registry, Context7 | Official Sentry SDK for TanStack Start React; guarded to stay dormant without DSN         |

### Code Quality & Testing

| Package / Technology | Research Baseline | Latest Stable      | Selected Version     | Verification Source    | Selection Reason                                          |
| -------------------- | ----------------- | ------------------ | -------------------- | ---------------------- | --------------------------------------------------------- |
| `oxlint`             | `1.95.0`          | `1.95.0`           | `^1.95.0` (`1.95.0`) | npm registry, Context7 | Latest stable linter                                      |
| `oxfmt`              | `0.80.0`          | `0.80.0`           | `^0.80.0` (`0.80.0`) | npm registry, Context7 | Latest stable formatter                                   |
| `vitest` / `jsdom`   | `5.1.2` / —       | `5.1.2` / `31.0.1` | `^5.1.2` / `^31.0.1` | npm registry, Context7 | Latest stable; `jsdom` prepared for future React UI tests |
| `@playwright/test`   | `1.65.1`          | `1.65.1`           | `^1.65.1` (`1.65.1`) | npm registry, Context7 | Latest stable; prepared for F26 browser QA                |

## Known Warnings & Risks

1. **Prerelease Dependency (`nitro@3.0.261103-rc`):** Official TanStack Start Vite integration relies on Nitro v3 (`latest` tag on npm is currently a release candidate). Pinned to `3.0.261103-rc`; production build and startup verified locally.
2. **Transitive Audit Finding (`esbuild <=0.24.2`, GHSA-67mh-4wv8-2f99, moderate):** Pulled transitively by `drizzle-kit@0.31.11 > @esbuild-kit/esm-loader > @esbuild-kit/core-utils > esbuild@0.18.20` (also triggers 2 deprecated subdependency notices for `@esbuild-kit/*`). Affects `drizzle-kit` CLI tooling only, not runtime frontend or Nitro production server bundles.
3. **Peer Dependencies:** `pnpm peers check` reports **0 peer dependency issues**.
4. **Deferred External Infrastructure:** PostgreSQL 18, Docker Compose, Caddy 2, 9Router, Midtrans, Sentry project DSN, Uptime Kuma, and R2/B2 backups are not provisioned or executed during F01.

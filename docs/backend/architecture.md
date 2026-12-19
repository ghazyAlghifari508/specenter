# P00 — Architecture Baseline

## Verified Architecture

### Pattern
**Integrated Full-Stack Modular Monolith + Dedicated Durable Worker** — single repository, single deployment unit.

### Processes
1. **Web Process** (TanStack Start + React + Nitro on Node.js 24): SSR, route serving, server functions, SSE streaming
2. **Dedicated Worker** (worker/ on Node.js 24 + pg-boss): Durable background job execution (deferred until P11)

### Data Layer
- **Relational Store:** PostgreSQL via Drizzle ORM + node-postgres
- **Queue:** pg-boss (deferred)
- **Current:** Browser localStorage under versioned keys (prototype only)

### Existing Implementation (Frontend Prototype)
- All domain operations go through typed service interfaces in `src/services/`
- Mock implementations in `src/services/mock/` backed by localStorage
- Zustand for cross-route session state
- TanStack Query for server-style state with SSR query integration
- No HTTP API, database, AI, auth, or payment integration

## Server/Client Isolation

Import protection enforced at build time:
- Browser bundles cannot import: `pg`, `drizzle-orm`, `drizzle-kit`, `pg-boss`, `better-auth`, `pino`, `midtrans-client`, `ai`, `@ai-sdk/openai-compatible`
- Browser bundles cannot import: `src/server/**`, `src/db/**`, `worker/**`
- SSR gets fresh QueryClient per request via `setupRouterSsrQueryIntegration`

## Key Architectural Constraints

1. **Service interfaces are the contract.** Mock implementations must be swappable without changing consumers.
2. **Domain logic lives in features/domain.** Service implementations call domain functions; they don't duplicate logic.
3. **Canonical state has one owner.** Zustand only for cross-route session state; everything else via TanStack Query or local state.
4. **Artifact versioning and stale-write protection.** PRD, AC, Design, Tasks all carry revision IDs and reject stale mutations.
5. **Generated HTML is untrusted.** Design documents render in sandboxed iframes. No script injection.
6. **Ownership enforced in services.** Route guards are not authorization; every service validates `accountId`/`ownerId`.

## Deferred Server Boundaries

| Boundary | File | Status |
|---|---|---|
| Auth | `src/server/auth/index.ts` | Deferred (P03) |
| AI | `src/server/ai/index.ts` | Deferred (P06) |
| DB | `src/db/index.ts` | Deferred (P02) |
| Worker | `worker/README.md` | Deferred (P11) |
| Payment | `src/server/payment/midtrans.ts` | Deferred (P12) |
| Logger | `src/server/logger.ts` | Dormant (P14) |
| Sentry | `src/server/monitoring/sentry.ts` | Dormant without DSN |

## Technology Stack Classification

See `repository-audit.md` for the full technology stack table.

## Planned Production Topology

```
Internet → Caddy (TLS) → TanStack Start Web Process (port 3000) → PostgreSQL
                                                                  ← Dedicated Worker (pg-boss)
```

- Logging: Pino + Sentry
- Deployment: Self-hosted Linux VPS
- Backups: Off-site (R2/B2)
- Monitoring: Uptime Kuma
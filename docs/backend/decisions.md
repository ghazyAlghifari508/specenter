# P00 — Architectural Decisions

## Accepted Decisions

| ID | Decision | Rationale | Affected Phases |
|---|---|---|---|
| D01 | Integrated Full-Stack Modular Monolith | Single repo, single deployment; avoids microservice complexity for this scale | All |
| D02 | Dedicated Worker for durable generation | Long-running AI generation must not block web process; pg-boss for job lifecycle | P07–P11 |
| D03 | Drizzle ORM over raw SQL | Type-safe queries, schema migrations, existing configuration | P02 |
| D04 | Better Auth for authentication | Supports Google/GitHub OAuth, Drizzle adapter, TanStack Start cookies | P03 |
| D05 | 9Router as AI gateway | OpenAI-compatible, supports structured outputs and streaming | P06 |
| D06 | Midtrans for payments | Supports Indonesian payment methods (QRIS, VA, GoPay, etc.) | P12 |
| D07 | Pino for logging | Structured JSON logging, performance, existing server boundary | P14 |
| D08 | Sentry for error monitoring | Dormant without DSN; tracesSampleRate 0.1 in production, 1.0 in dev | P14 |
| D09 | localStorage for prototype | No DB setup needed during frontend development; versioned keys | F01–F26 |
| D10 | Service interface pattern | Mock/real swap without consumer changes | All migration phases |
| D11 | Domain logic in features/domain | Services orchestrate; domain owns rules and validation | All |
| D12 | Sandboxed iframe for Design rendering | Generated HTML is untrusted; prevents XSS | P09 |

## Proposed Decisions (Requiring User Approval)

| ID | Question | Options | Technical Implications | Recommended | Deadline Phase | Blocks P01? |
|---|---|---|---|---|---|---|
| UD01 | Subscription vs credit top-up for usage | (a) Monthly subscription with usage allowance; (b) Pay-as-you-go credits | (a) Simpler, matches current mock; (b) More flexible, complex accounting | Monthly subscription with usage allowance | P12 | No |
| UD02 | Usage accounting unit | (a) Per-operation tokens; (b) Character-based; (c) Request count | Mock currently uses "operations" — keep simple | Request count with weight per operation type | P06 | No |
| UD03 | Plan entitlements (free vs pro vs max) | Current mock: free (3 projects, basic), pro (unlimited, full), max (enterprise) | Keep existing plan structure from mock | Keep current | P12 | No |
| UD04 | Project deletion and retention | (a) Soft delete with retention period; (b) Hard delete; (c) Archive only | Mock supports archive and hard delete | Soft delete with 30-day retention | P04 | No |
| UD05 | Artifact versioning depth | (a) Unlimited; (b) Last N versions; (c) Per-plan limits | Mock stores all versions | Last 50 versions per artifact | P08 | No |
| UD06 | Existing prototype data migration | (a) In-place migration script; (b) Fresh start for fullstack; (c) Manual export/import | LocalStorage data can be migrated via script | In-place migration when first deploying | P14 | No |
| UD07 | AI model selection | (a) 9Router default; (b) Configurable per-operation; (c) Plan-based model tier | 9Router supports multiple models; simpler = single default | Single 9Router default, model tier per plan | P06 | No |
| UD08 | Admin role provisioning | (a) Env-var allow-list; (b) Admin flag on account; (c) Separate admin table | Current mock uses `VITE_MOCK_ADMIN_ACCOUNT_IDS` | Admin flag on account, seeded via config | P03 | No |
| UD09 | Subscription renewal | (a) Automatic; (b) Manual; (c) Both configurable | Midtrans supports both | Automatic with manual option | P12 | No |

## Rejected Alternatives

| Alternative | Reason | Relevant Decision |
|---|---|---|
| Microservices architecture | Overkill for current scale; adds operational complexity | D01 |
| Redis/Sidekiq for job queue | Additional infrastructure; pg-boss shares PostgreSQL | D02 |
| Prisma over Drizzle | Drizzle has better TypeScript support and smaller bundle | D03 |
| Next.js over TanStack Start | TanStack Start already in use; migration would be expensive | — |
| Auth.js over Better Auth | Better Auth has better TanStack Start integration | D04
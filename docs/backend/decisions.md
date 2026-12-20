# Specenter — Architectural Decisions

## Accepted Decisions

| ID  | Decision                                                                                  | Status                     | Rationale                                                                                                                   | Affected Phases      |
| --- | ----------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| D01 | Integrated Full-Stack Modular Monolith                                                    | ACCEPTED                   | Single repo, single deployment; avoids microservice complexity for this scale                                               | All                  |
| D02 | Dedicated Worker for durable generation                                                   | ACCEPTED                   | Long-running AI generation must not block web process; pg-boss for job lifecycle                                            | P06–P11              |
| D03 | Drizzle ORM over raw SQL                                                                  | ACCEPTED                   | Type-safe queries, schema migrations, existing configuration                                                                | P02                  |
| D04 | Better Auth for authentication                                                            | ACCEPTED                   | Supports Google/GitHub OAuth, Drizzle adapter, TanStack Start cookies                                                       | P03                  |
| D05 | 9Router as AI gateway                                                                     | ACCEPTED                   | OpenAI-compatible, supports structured outputs and streaming                                                                | P06                  |
| D06 | Midtrans for payments                                                                     | ACCEPTED                   | Supports Indonesian payment methods (QRIS, VA, GoPay, etc.)                                                                 | P12                  |
| D07 | Pino for logging                                                                          | ACCEPTED                   | Structured JSON logging, performance, existing server boundary                                                              | P14                  |
| D08 | Sentry for error monitoring                                                               | ACCEPTED                   | Dormant without DSN; tracesSampleRate 0.1 in production, 1.0 in dev                                                         | P14                  |
| D09 | localStorage for prototype                                                                | ACCEPTED                   | No DB setup needed during frontend development; versioned keys                                                              | F01–F26              |
| D10 | Service interface pattern                                                                 | ACCEPTED                   | Mock/real swap without consumer changes                                                                                     | All migration phases |
| D11 | Domain logic in features/domain                                                           | ACCEPTED                   | Services orchestrate; domain owns rules and validation                                                                      | All                  |
| D12 | Sandboxed iframe for Design rendering                                                     | ACCEPTED                   | Generated HTML is untrusted; prevents XSS                                                                                   | P09                  |
| D13 | Account as application identity                                                           | ACCEPTED                   | Application profile linked to Better Auth user, not duplicating auth identity                                               | P03                  |
| D14 | Server-authoritative admin flag                                                           | ACCEPTED (implemented P03) | Admin flag on account record (`accounts.is_admin`), decided server-side, never browser-supplied. Provisioning is still UD08 | P03                  |
| D15 | Optimistic concurrency via revisions                                                      | ACCEPTED                   | All artifact mutations check revision match before write                                                                    | P04–P10              |
| D16 | Content vs layout separation (Design)                                                     | ACCEPTED                   | `updateDesignContent` advances version; `updateDesignLayout` does not                                                       | P09                  |
| D17 | JSONB for cohesive artifacts                                                              | ACCEPTED                   | Discovery drafts, tech-stack drafts, wireframe, assistant state stored as JSONB                                             | P05–P10              |
| D18 | Wireframe is active feature, not legacy                                                   | ACCEPTED                   | Wireframe is consumed by feature-canvas-page; NOT excluded                                                                  | P07                  |
| D19 | Sitemap explicitly excluded                                                               | ACCEPTED                   | Sitemap is not part of intended product scope. No tables, endpoints, or UI.                                                 | All                  |
| D20 | Free = 1 project, Starter = 3 projects                                                    | ACCEPTED                   | Corrected from P00 inaccuracy. Current source code is authoritative.                                                        | P04, P12             |
| D21 | Build = Task (internal id only)                                                           | ACCEPTED                   | User-facing name is Build; internal identifiers may remain `task`                                                           | P10                  |
| D22 | Admin audit trails deferred                                                               | ACCEPTED                   | Not a confirmed requirement; add if needed in P13                                                                           | P13                  |
| D23 | AI operation classification: interactive streaming, short structured, local deterministic | ACCEPTED                   | Classification drives streaming, durability, and worker requirements                                                        | P06                  |
| D24 | Worker foundations move to P06                                                            | ACCEPTED                   | Essential durable execution required before P07 generation operations                                                       | P06                  |
| D25 | Usage measurements separate from commercial policy                                        | ACCEPTED                   | Factual execution data stored; billing policy applied at read time                                                          | P06, P12             |
| D26 | Better Auth session cookie is the only authentication authority                           | ACCEPTED                   | Client store is a projection of the server snapshot; no browser value can authenticate                                      | P03                  |
| D27 | Account linking disabled                                                                  | ACCEPTED                   | Signing in with a second provider on an existing email errors instead of attaching silently                                 | P03                  |
| D28 | Application identity is `accounts.id`, not the Better Auth user id                        | ACCEPTED                   | Auth identity stays Better Auth-owned; domain ownership references the application account                                  | P03 + later          |
| D29 | Account deletion unavailable until owning domains exist                                   | ACCEPTED                   | Cascading project/billing deletions aren't defined yet; UI states unavailability rather than faking it                      | P03 + later          |

## Proposed Decisions (Requiring User Approval)

| ID   | Question                                | Options                                                                                            | Technical Implications                                                               | Recommendation                                 | Deadline Phase | Blocks P01? | Blocks P02? |
| ---- | --------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------- | -------------- | ----------- | ----------- |
| UD01 | Subscription vs credit top-up for usage | (a) Monthly subscription with usage allowance; (b) Pay-as-you-go credits                           | (a) Simpler, matches current mock; (b) More flexible, complex accounting             | Monthly subscription with usage allowance      | P12            | No          | No          |
| UD02 | Usage accounting unit                   | (a) Per-operation tokens; (b) Character-based; (c) Request count                                   | Mock currently uses "operations" — keep simple                                       | Request count with weight per operation type   | P06            | No          | No          |
| UD03 | Plan entitlements (free vs pro vs max)  | Current mock: free (1 project), starter (3), pro (unlimited, full AI), max (unlimited, enterprise) | Keep existing plan structure from mock. **Note: corrected from P00** (free=1, not 3) | Keep current                                   | P12            | No          | No          |
| UD04 | Project deletion and retention          | (a) Soft delete with retention period; (b) Hard delete; (c) Archive only                           | Mock supports archive and hard delete                                                | Soft delete with 30-day retention              | P04            | No          | No          |
| UD05 | Artifact versioning depth               | (a) Unlimited; (b) Last N versions; (c) Per-plan limits                                            | Mock stores all versions                                                             | Last 50 versions per artifact                  | P08            | No          | No          |
| UD06 | Existing prototype data migration       | (a) In-place migration script; (b) Fresh start for fullstack; (c) Manual export/import             | localStorage data can be migrated via script                                         | In-place migration when first deploying        | P14            | No          | No          |
| UD07 | AI model selection                      | (a) 9Router default; (b) Configurable per-operation; (c) Plan-based model tier                     | 9Router supports multiple models; simpler = single default                           | Single 9Router default, model tier per plan    | P06            | No          | No          |
| UD08 | Admin role provisioning                 | (a) Env-var allow-list; (b) Admin flag on account; (c) Separate admin table                        | Current mock uses `VITE_MOCK_ADMIN_ACCOUNT_IDS`                                      | Admin flag on account, seeded via config (D14) | P03            | No          | No          |
| UD09 | Subscription renewal                    | (a) Automatic; (b) Manual; (c) Both configurable                                                   | Midtrans supports both                                                               | Automatic with manual option                   | P12            | No          | No          |

## Unresolved Decisions (Status Unchanged)

| ID   | Question                      | Status     | Notes                                                                                          |
| ---- | ----------------------------- | ---------- | ---------------------------------------------------------------------------------------------- |
| UD01 | Subscription vs credit top-up | UNRESOLVED | Not blocking architecture                                                                      |
| UD02 | Usage accounting unit         | UNRESOLVED | Not blocking architecture                                                                      |
| UD03 | Plan entitlements             | UNRESOLVED | Current mock structure documented; P04 defers server project-limit enforcement (D38)           |
| UD04 | Project deletion retention    | UNRESOLVED | Provisional reversible soft delete implemented in P04 (D37); final retention policy still open |
| UD05 | Artifact versioning depth     | UNRESOLVED | 50-version cap modeled as default                                                              |
| UD06 | Prototype data migration      | UNRESOLVED | Not needed until production deployment; P04 leaves `specenter.mock-projects.*` untouched       |
| UD08 | Admin role provisioning       | UNRESOLVED | Secure boundary implemented (D14); no approved way to grant admin rights exists yet            |
| UD09 | Subscription renewal          | UNRESOLVED | Not blocking architecture                                                                      |

## AI Model Configuration (Pre-P06)

| ID   | Decision           | Status                    | Resolution                                                                                                                                                                                                                         |
| ---- | ------------------ | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UD07 | AI model selection | RESOLVED (user selection) | Specenter AI generation uses the 9Router model/combo id `specenter` by default (`DEFAULT_AI_MODEL_ID` in `src/server/ai/index.ts`), configurable via server-only `NINE_ROUTER_MODEL`. Gateway request wiring remains owned by P06. |

## Resolved Decisions (During P01)

| ID  | Decision                     | Status   | Resolution                                                      |
| --- | ---------------------------- | -------- | --------------------------------------------------------------- |
| —   | Sitemap exclusion            | RESOLVED | Explicitly removed from product scope per user instruction      |
| —   | Free plan project limit (1)  | RESOLVED | Corrected from P00 error; current source code is authoritative  |
| —   | Wireframe status             | RESOLVED | Confirmed active — consumed by Feature Canvas page              |
| —   | Worker foundations timing    | RESOLVED | Move essential foundations to P06; P11 for remaining            |
| —   | Admin audit trails           | RESOLVED | Deferred; not a confirmed requirement                           |
| —   | Build (not Task) naming      | RESOLVED | User-facing name is Build; internal identifiers may remain task |
| —   | Plan entitlement discrepancy | RESOLVED | P00 documented 3 projects for free; actual is 1. Corrected.     |

## Rejected Alternatives

| Alternative                          | Reason                                                             | Relevant Decision |
| ------------------------------------ | ------------------------------------------------------------------ | ----------------- |
| Microservices architecture           | Overkill for current scale; adds operational complexity            | D01               |
| Redis/Sidekiq for job queue          | Additional infrastructure; pg-boss shares PostgreSQL               | D02               |
| Prisma over Drizzle                  | Drizzle has better TypeScript support and smaller bundle           | D03               |
| Next.js over TanStack Start          | TanStack Start already in use; migration would be expensive        | —                 |
| Auth.js over Better Auth             | Better Auth has better TanStack Start integration                  | D04               |
| Event sourcing for artifact versions | No demonstrated requirement; simpler version history sufficient    | —                 |
| Collaborative editing infrastructure | No demonstrated requirement                                        | —                 |
| Separate Wireframe/Sitemap route     | Wireframe integrated into Feature Canvas; no separate route needed | D18               |
| Restoring Sitemap feature            | Explicitly removed from product scope                              | D19               |

## P02 Implementation Decisions

| ID  | Decision                                          | Status      | Rationale                                                                                                                                                                               |
| --- | ------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D26 | Module-level pool singleton with globalThis cache | IMPLEMENTED | Prevents pool duplication during Vite HMR while avoiding global mutable state without justification. See `src/db/pool.ts`.                                                              |
| D27 | Lazy pool initialisation                          | IMPLEMENTED | Pool is created on first `getPool()`/`getDatabase()` call, not at module import time. This avoids requiring a live database during build or in tests that don't use PostgreSQL.         |
| D28 | Custom env loading script for CLI                 | IMPLEMENTED | Drizzle Kit loads `.env` only (not `.env.local`). `scripts/db.mjs` loads both with correct precedence, so all database commands work with the configured local development environment. |
| D29 | Empty schema registry for P02                     | IMPLEMENTED | Drizzle Kit v0.31.x supports generating migrations from an empty schema. The schema entry point exists but contains no business tables. P03+ add tables in their owning phases.         |
| D30 | NodePgDatabase typed type                         | IMPLEMENTED | `SpecenterDatabase = NodePgDatabase<typeof schema>` — type automatically includes all registered schema tables as they're added.                                                        |
| D31 | No custom migration tracking table                | IMPLEMENTED | Drizzle Kit manages its own `__drizzle_migrations` metadata table. No custom migration bookkeeping is needed.                                                                           |
| D32 | Pino logging for database operations              | IMPLEMENTED | Reuses existing server Pino logger for pool creation, config loading, and error events. No credentials in log messages.                                                                 |

## P04 Implementation Decisions

| ID  | Decision                                                                   | Status                  | Rationale                                                                                                                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D33 | Project identifiers are route-safe `text` ids (`proj_*`), not UUID columns | IMPLEMENTED (P04)       | Existing routes/draft creation use string ids. New clients generate `proj_<uuid>` for retry idempotency; the server generates the same format when omitted; client-supplied ids are validated and never reused across owners. Legacy fixture ids are not reinterpreted.          |
| D34 | Project ownership references `accounts.id` (UUID) with non-null FK         | IMPLEMENTED (P04)       | Application identity is distinct from Better Auth `user.id`. Every project predicate scopes to the session-derived account. FK uses `ON DELETE restrict` because account deletion remains governed by D29/future domains.                                                        |
| D35 | Project metadata concurrency uses an integer `revision`                    | IMPLEMENTED (P04)       | Matches account-profile style. Rename/archive/restore/delete require `expectedRevision` enforced atomically in SQL. Workspace metadata transitions bump revision/timestamp atomically; task workspace keeps its own `expectedUpdatedAt` guard. Artifact revisions stay separate. |
| D36 | Deferred workspace artifacts use a transitional browser-local overlay      | IMPLEMENTED (temporary) | Key `specenter.project-artifacts.v1`, scoped by server-derived canonical owner/project id. Overlay schema excludes canonical metadata, attaches only to authorized canonical projects, and is paired with narrow authenticated server metadata transitions. P05–P10 replace it.  |
| D37 | Project deletion is provisionally reversible soft delete (`deleted_at`)    | PROVISIONAL (UD04 open) | UD04 has no approved final retention policy. Soft delete excludes access/mutations and preserves identity/data without purge, trash UI, or recovery workflow. Not an approved final policy.                                                                                      |
| D38 | Server-side project-limit enforcement deferred to P12                      | INTERIM                 | UD03/plan entitlements unresolved and no approved server subscription source exists. Client mock subscription state is never trusted; no quotas are enforced yet and no fake paid defaults are assumed.                                                                          |

## Explicitly Excluded Product Scope

- **Sitemap**: No database table, API, UI, generation, or persistence. Residual schema references exist for legacy migration only.
- **Credit top-up**: Not approved commercial policy.
- **Pay-as-you-go credits**: Not approved (UD01).
- **Wireframe as separate surface**: Integrated into Feature Canvas; not a separate workspace.
- **CLI integration**: Not confirmed active (schema exists, mock exists, implement route redirects to tasks).
- **Separate List view for tasks**: Replaced by Phases view.

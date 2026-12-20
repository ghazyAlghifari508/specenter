# Specenter — Backend Architecture

## Verified Product Scope (P01)

### CONFIRMED ACTIVE Capabilities

| Capability                                                             | Entry Point                                                     | Evidence Classification               |
| ---------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------- |
| Public application (landing, pricing, changelog, help, contact, legal) | `src/routes/_public/`                                           | CONFIRMED ACTIVE                      |
| Authentication (login, register)                                       | `src/routes/login.tsx`, `src/routes/register.tsx`               | CONFIRMED ACTIVE (P03: Better Auth)   |
| Onboarding                                                             | `src/routes/onboarding.tsx`                                     | CONFIRMED ACTIVE (P03: server-backed) |
| Account settings                                                       | `src/routes/_user/settings/`                                    | CONFIRMED ACTIVE (mock)               |
| Project management (CRUD, lifecycle, dashboard)                        | `src/routes/_user/_dashboard/`, `src/routes/_user/projects/`    | CONFIRMED ACTIVE                      |
| Discovery / Idea analysis                                              | `src/routes/_user/projects/$projectId/discovery.tsx`            | CONFIRMED ACTIVE                      |
| Tech Stack recommendation                                              | `src/routes/_user/projects/$projectId/tech-stack.tsx`           | CONFIRMED ACTIVE                      |
| Feature Canvas (graph-based)                                           | `src/routes/_user/projects/$projectId/features.tsx`             | CONFIRMED ACTIVE                      |
| Wireframe (embedded in Features workspace)                             | `src/features/wireframe/` (consumed by feature-canvas-page.tsx) | CONFIRMED ACTIVE                      |
| PRD / Specification                                                    | `src/routes/_user/projects/$projectId/prd.tsx`                  | CONFIRMED ACTIVE                      |
| Acceptance Criteria                                                    | `src/routes/_user/projects/$projectId/ac.tsx`                   | CONFIRMED ACTIVE                      |
| Design                                                                 | `src/routes/_user/projects/$projectId/design.tsx`               | CONFIRMED ACTIVE                      |
| Build / Tasks                                                          | `src/routes/_user/projects/$projectId/tasks.tsx`                | CONFIRMED ACTIVE                      |
| Export                                                                 | `src/routes/_user/projects/$projectId/export.tsx`               | CONFIRMED ACTIVE                      |
| Workspace Assistant (composer)                                         | `src/features/project-assistant/`                               | CONFIRMED ACTIVE                      |
| Billing & subscription                                                 | `src/routes/_user/settings/billing.tsx`, billing routes         | CONFIRMED ACTIVE (mock)               |
| Admin panel                                                            | `src/routes/admin/`                                             | CONFIRMED ACTIVE (mock)               |
| Pricing page                                                           | `src/routes/_public/pricing.tsx`                                | CONFIRMED ACTIVE                      |
| Generation pipeline (mock)                                             | `src/services/mock/*-generation.ts`                             | CONFIRMED ACTIVE (mock)               |

### CONDITIONAL Capabilities

| Capability              | Status      | Notes                                                                                                                            |
| ----------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------- |
| CLI / agent integration | CONDITIONAL | Mock service exists, Task schema includes CLI state, but `/$projectId/implement` redirects to tasks. Requires user confirmation. |
| AI implementation agent | CONDITIONAL | Referenced in pricing as `aiAgentIncluded` for pro/max plans, but no runtime implementation exists.                              |

### EXCLUDED Capabilities

| Capability | Status             | Evidence                                                                                                                                                                                |
| ---------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sitemap    | EXPLICITLY REMOVED | Schema only (`src/features/sitemap/domain/sitemap-schema.ts`); no routes, no UI. Referenced only in project schema and wireframe migration for legacy support. No runtime reachability. |

### LEGACY / RESIDUAL References

| Reference                         | Path                                                   | Status                                                                      |
| --------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------- |
| `ProjectSitemapStateSchema`       | `src/schemas/project.ts`                               | Imported but field only exists for backward compat with wireframe migration |
| `SaveSitemapRequest`              | `src/services/projects.ts`                             | Interface only; no runtime consumer                                         |
| `ProjectSitemapState`             | `src/features/sitemap/domain/sitemap-schema.ts`        | Schema only, no UI                                                          |
| Wireframe migration reads sitemap | `src/features/wireframe/domain/wireframe-migration.ts` | `metadataFromLegacySitemap()` — handles legacy migration path               |

### UNVERIFIED

| Capability            | Reason                                                                               |
| --------------------- | ------------------------------------------------------------------------------------ |
| Credit top-up         | Mock billing catalog includes `ExtraUsagePackage` but no confirmed commercial policy |
| Pay-as-you-go credits | UD01 unresolved                                                                      |

## Pattern

**Integrated Full-Stack Modular Monolith + Dedicated Durable Worker** — single repository, single deployment unit.

### Processes

1. **Web Process** (TanStack Start + React + Nitro on Node.js 24): SSR, route serving, server functions, SSE streaming
2. **Dedicated Worker** (`worker/` on Node.js 24 + pg-boss): Durable background job execution (deferred until P06/P11)

### Data Layer

- **Relational Store:** PostgreSQL via Drizzle ORM + node-postgres
- **Queue:** pg-boss (deferred)
- **Current:** PostgreSQL is authoritative for auth/accounts (P03), project identity/ownership/metadata/lifecycle (P04), and Discovery/Tech Stack artifacts — Discovery draft, confirmed Discovery context, Tech Stack draft, and Feature Generation handoff (P05). Deferred workspace artifacts (Feature Canvas, Wireframe, PRD, AC, Design, Build, assistant state) remain browser-local under the transitional key `specenter.project-artifacts.v1` until P07–P10 migrate them; retired P05 fields in legacy overlays are ignored and preserved raw. Legacy prototype libraries (`specenter.mock-projects.*`) are untouched (UD06 unresolved).

## Logical Domain Boundaries

```
┌─────────────────────────────────────────────────────────────┐
│                    Modular Monolith                         │
│                                                             │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐ │
│  │  Auth &   │  │ Project  │  │Discovery │  │  Tech      │ │
│  │  Account  │  │ Mgmt     │  │& Analysis │  │  Stack     │ │
│  └──────────┘  └──────────┘  └──────────┘  └────────────┘ │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐ │
│  │ Feature  │  │ PRD & AC │  │  Design  │  │  Build     │ │
│  │ Canvas   │  │          │  │          │  │  (Tasks)   │ │
│  └──────────┘  └──────────┘  └──────────┘  └────────────┘ │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐ │
│  │Assistant │  │ AI Exec  │  │ Billing  │  │  Admin     │ │
│  │Workspace │  │ Engine   │  │ & Usage  │  │            │ │
│  └──────────┘  └──────────┘  └──────────┘  └────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### Domain Responsibilities

| Domain                  | Responsibility                                                  | Owned Data                                 | Implementation Phase |
| ----------------------- | --------------------------------------------------------------- | ------------------------------------------ | -------------------- |
| **Auth & Account**      | Authentication, session management, account profile, onboarding | Users, sessions, accounts, OAuth links     | P03                  |
| **Project Management**  | Project CRUD, lifecycle, ownership, planning stages             | Projects                                   | P04                  |
| **Discovery**           | Adaptive Q&A, idea analysis, confirmed context                  | Discovery drafts, confirmed context        | P05                  |
| **Tech Stack**          | Stack recommendation, selection, compatibility                  | Tech stack drafts, selections              | P05                  |
| **Feature Canvas**      | Feature/subfeature hierarchy, graph layout, wireframe           | Feature graph, wireframe state             | P07                  |
| **PRD & AC**            | Document editing, version history, generation                   | PRD documents, AC documents, versions      | P08                  |
| **Design**              | Screen-based design, HTML artifact, editing                     | Design artifacts, screens, proposals       | P09                  |
| **Build**               | Task decomposition, dependencies, kanban, canvas                | Task plans, tasks, phases                  | P10                  |
| **Workspace Assistant** | Composer, proposals, conversation history                       | Conversations, proposals                   | P08–P10              |
| **AI Execution**        | Operation registration, provider dispatch, output validation    | Execution records, operation metadata      | P06                  |
| **Billing & Usage**     | Subscriptions, usage accounting, plan enforcement               | Subscriptions, usage records, transactions | P12                  |
| **Admin**               | User management, operational oversight                          | (Derived from authoritative data)          | P13                  |

## Authentication and Authorization

### Architecture

- Better Auth owns authentication identity, OAuth accounts, and sessions (implemented in P03).
- Application account profiles link to Better Auth user identity via `userId` (`accounts.user_id → user.id`). `accounts.id` is the stable application identity used for domain ownership; P04 implements `projects.owner_id → accounts.id` (UUID, non-null, `ON DELETE restrict`).
- Every protected operation derives identity from trusted server-side session, not from browser-supplied `ownerId`.
- Authorization is enforced at the service layer, not only in route guards.

### How Domain Phases Obtain Account Identity

Domain phases (implemented for projects in P04 via `requireAuthenticatedAccount` in `src/server/auth/request-account.ts`) receive identity the same way P03 account operations do:

```text
route / component → createServerFn (src/services/*-functions.ts)
  → server-only implementation (src/server/...)
  → getSessionFromRequest(request)  // validated Better Auth session
  → application account (accounts, by user_id)
  → domain operation scoped by account id
```

Rules:

- The server derives the application account from the session cookie. Never accept `ownerId`/`accountId` from the browser as authority.
- Client transport modules for server functions live outside `src/server/` (import protection denies `src/server/**` to client bundles); they hold no server logic.
- Administrative access, when needed, is checked from `accounts.is_admin` on the server.

### Implemented P03 Surface

- Better Auth handler: `src/server/auth/index.ts`, mounted at `/api/auth/*` by `src/routes/api/auth.$.ts`.
- Client: `src/lib/auth-client.ts`; OAuth initiation in `src/services/auth-client-adapter.ts`.
- Providers: Google and GitHub.
- Application account lifecycle: `src/server/account-lifecycle.ts`; transport: `src/services/auth-functions.ts`.
- Tables: `user`, `session`, `account`, `verification` (Better Auth) and `accounts`, `onboarding_preferences` (application).
- Details: `docs/backend/authentication.md`.

### Implemented P04 Surface

- Canonical project table: `projects` in `src/db/schema/projects.ts`, migration `drizzle/0002_happy_kylun.sql`.
- Owner identity: `accounts.id` via `requireAuthenticatedAccount()` (`src/server/auth/request-account.ts`); browser-supplied `ownerId` is non-authoritative and absent from server transport inputs.
- Server orchestration: `src/server/project-lifecycle.ts` + `src/server/projects/store.ts` (owner-scoped predicates, atomic revision checks, narrow typed workspace transitions).
- Client transport: `src/services/project-functions.ts` (`createServerFn`) returns explicit result unions and `CanonicalProjectRecord` payloads.
- Runtime service adapter: `src/services/project-client.ts` (`serverProjectService`) replaces the mock project service as the runtime default for P04 operations.
- Canonical vs deferred boundary: PostgreSQL owns project identity, ownership, name, description, lifecycle, planning stage, revision, timestamps, deletion marker, and the initial Discovery draft. Deferred workspace artifacts (Discovery edits/confirmed context, Tech Stack, Feature Canvas, Wireframe, PRD, AC, Design, Build, Assistant state) remain in the explicitly transitional browser-local overlay (`src/services/project-artifacts.ts`, key `specenter.project-artifacts.v1`) and are preserved through narrow server metadata transitions.
- Deletion is provisionally reversible soft delete (`deleted_at`); UD04 retention remains unresolved (no purge job or trash UI).
- Details: `docs/backend/projects.md`, `docs/backend/phases/P04.md`.

### Implemented P05 Surface

- Canonical planning artifacts are stored on the owner-scoped `projects` row (`src/db/schema/projects.ts`, migration `drizzle/0003_light_cerise.sql`): `discovery_draft`, `confirmed_discovery`, `tech_stack_draft`, `feature_generation_handoff`, `discovery_write_revision`, `tech_stack_write_revision`.
- Authenticated server operations in `src/server/project-lifecycle.ts` + transaction/conditional-update logic in `src/server/projects/planning-store.ts`: `saveDiscoveryDraft`, `completeDiscovery`, `saveTechStackDraft`, `completeTechStackAndGenerateFeatures`.
- Client transport: `saveDiscoveryDraftFn`, `completeDiscoveryFn`, `saveTechStackDraftFn`, `completeTechStackAndGenerateFeaturesFn` in `src/services/project-functions.ts`; dynamic server-only imports preserve client/server boundary.
- Runtime adapter: `serverProjectService` (`src/services/project-client.ts`) routes all four operations to real server functions with required `expectedRevision` + `expectedWriteRevision`; the four obsolete transitional transition types are removed.
- Server-authoritative validation: strict Zod transport inputs (`src/schemas/project.ts`), Discovery/Stack domain validators (`src/features/discovery/domain/discovery-validation.ts`, `src/features/tech-stack/domain/stack-validation.ts`), runtime-validated JSONB reads (`src/server/projects/records.ts`), and canonical confirmed-context/handoff construction.
- Later transitional operations validate persisted P05 prerequisites where they advance or depend on later planning stages (`hasCompletePlanningSourceChain` in `src/server/projects/planning-source.ts`).
- Overlay: P05 fields retired from active LocalStorage authority; legacy v1 envelopes decode safely preserving deferred artifacts and raw legacy data (`src/services/project-artifacts.ts`).
- Details: `docs/backend/planning-persistence.md`, `docs/backend/phases/P05.md`.

### Authorization Boundaries

| Operation            | Authorization Check                              | Enforcement Layer |
| -------------------- | ------------------------------------------------ | ----------------- |
| Project listing      | Authenticated, own projects only                 | Service           |
| Project read         | Authenticated, owner match                       | Service           |
| Project mutation     | Authenticated, owner match                       | Service           |
| Artifact read        | Authenticated, project owner                     | Service           |
| Artifact mutation    | Authenticated, project owner                     | Service           |
| Version history      | Authenticated, project owner                     | Service           |
| Restore              | Authenticated, project owner                     | Service           |
| Assistant operations | Authenticated, project owner                     | Service           |
| Generation requests  | Authenticated, project owner, entitlement check  | Service           |
| Account data         | Authenticated, own account                       | Service           |
| Billing data         | Authenticated, own account                       | Service           |
| Admin operations     | Authenticated, admin role (server-authoritative) | Service           |

### Error Behavior

- Unauthenticated: 401
- Unauthorized: 403 (no information about existence)
- Not found: 404 (indistinguishable from unauthorized for resources)
- Archived/deleted: 404 or 410

## Service Orchestration

### Request Flow

```
UI → Typed client-facing contract (shared types)
   → Server transport boundary (server function / route)
   → Authentication (Better Auth session)
   → Authorization (ownership + entitlement)
   → Domain operation (feature/domain logic)
   → Persistence (Drizzle ORM → PostgreSQL)
   → Validated response (Zod schema)
```

### Transport

- TanStack Start server functions for direct UI-to-server operations.
- Server routes for webhook endpoints (Midtrans).
- Streaming responses for AI generation.
- Internal server-only functions for worker-orchestrated operations.

## Transaction Architecture

### Operations Requiring Database Transactions

| Operation                    | Preconditions                                                                                            | Write Set                                                          | Concurrency           |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------- |
| Project creation             | Authenticated, within plan limit                                                                         | Project record                                                     | Optimistic            |
| Draft confirmation           | Valid draft state                                                                                        | Project stage + artifact                                           | Optimistic            |
| Discovery draft save         | Authenticated owner, active, not workspace-locked, matching `expectedRevision` + `expectedWriteRevision` | Discovery draft + metadata + write revision                        | Optimistic + row lock |
| Discovery completion         | Valid draft/confirmed rules, owner, revisions                                                            | Discovery draft + confirmed context + handoff invalidation + stage | Optimistic + row lock |
| Tech Stack draft save        | Confirmed Discovery source revision, valid stack refs/compatibility revision, owner, revisions           | Tech Stack draft + handoff invalidation + write revision           | Optimistic + row lock |
| Tech Stack completion        | Required selections, deterministic compatibility, validated handoff, owner, revisions                    | Stack draft + handoff + stage                                      | Optimistic + row lock |
| Planning stage transition    | Valid transition, prereqs met (P05 chain where later-stage)                                              | Project stage                                                      | Optimistic            |
| Artifact publication         | Valid artifact, source revision match                                                                    | Artifact + version                                                 | Optimistic (revision) |
| Version creation             | Source revision match                                                                                    | Artifact version                                                   | Optimistic            |
| Version restoration          | Valid restore target                                                                                     | Artifact + new version                                             | Optimistic            |
| Assistant-generated mutation | Valid proposal, base revision match                                                                      | Artifact + proposal                                                | Optimistic            |
| Usage reservation            | Active entitlement, sufficient balance                                                                   | Usage record                                                       | Optimistic            |
| Usage reconciliation         | Valid execution record                                                                                   | Usage + execution                                                  | Idempotent            |
| Subscription change          | Valid transition                                                                                         | Subscription                                                       | Optimistic            |
| Payment webhook              | Idempotency key, valid signature                                                                         | Transaction + subscription                                         | Idempotent            |

### Long-Running External Calls

- AI inference, payment provider calls, and remote asset operations MUST NOT hold database transactions open.
- Pattern: Register operation → Execute externally → Validate output → Atomic publication.

## Concurrency Architecture

### Stale-Write Protection

Consistent optimistic concurrency using artifact revision identifiers:

- Discovery: `computeDiscoveryRevision` content digest for source context; `projects.discovery_write_revision` + `expectedRevision` for writes (P05)
- Tech Stack: `computeStackRevision` content digest for source/handoff context; `projects.tech_stack_write_revision` + `expectedRevision` for writes (P05)
- PRD: `documentRevision`, `meaningfulRevision`, source discovery/stack/feature revisions
- AC: workspace `revision`, source PRD revisions
- Design: `versionId`, `sourceReferences`
- Tasks: `planRevision`, `progressRevision`, source artifact revisions
- Project-level: `updatedAt`, `expectedUpdatedAt`

### Content vs. Presentation Updates

Design distinguishes:

- `updateDesignContent`: Changes screen HTML, advances `versionId`, requires `baseVersionId`
- `updateDesignLayout`: Changes position/device/viewport only, no content revision

Layout-only changes do not affect content revisions or downstream generation validity.

### Conflict Response

- Stale mutation → reject with `outdated` or conflict error.
- Delayed generation result → source revision check prevents overwriting newer user edits.
- Multiple tabs → revision check ensures last-write-wins with staleness detection.

## AI Execution Architecture

### Operation Classification

| Category              | Operations                                         | Streaming | Durability              |
| --------------------- | -------------------------------------------------- | --------- | ----------------------- |
| Interactive streaming | PRD/AC/Design/Task generation, assistant revisions | Yes       | Must survive navigation |
| Short structured      | Discovery analysis, tech-stack recommendation      | No        | May be synchronous      |
| Local deterministic   | Proposal review, artifact export                   | No        | N/A                     |

### Execution Lifecycle

```
Request → Auth + Authorization → Entitlement → Registration
  → AI Execution (provider) → Output Validation
  → Source Revision Verification → Atomic Publication → Usage Reconciliation
```

### Worker Requirements

Essential worker foundations required before P07:

- Durable execution that survives browser navigation/disconnection.
- Execution registration and status tracking.
- Cancellation support.
- Retry and idempotency for generation operations.

P11 handles remaining recovery, reliability, and operational requirements.

## Usage and Entitlement Architecture

### Usage Measurements (Foundation)

| Measurement                    | Purpose                   | Storage          |
| ------------------------------ | ------------------------- | ---------------- |
| Operation type                 | Accounting classification | Execution record |
| Execution count                | Volume tracking           | Execution record |
| Provider tokens (input/output) | Cost analysis             | Execution record |
| Model identity                 | Tier tracking             | Execution record |
| Account + project identity     | Ownership                 | Execution record |
| Execution status               | Validity                  | Execution record |
| Timestamps                     | Period tracking           | Execution record |

### Plan Structure (Current)

| Plan    | Project Limit | AI Agent | Extra Usage | Monthly Allowance |
| ------- | ------------- | -------- | ----------- | ----------------- |
| Free    | 1             | No       | No          | 100               |
| Starter | 3             | No       | No          | 100               |
| Pro     | Unlimited     | Yes      | Yes         | 100               |
| Max     | Unlimited     | Yes      | Yes         | 250               |

### Entitlement Enforcement (Foundational, P06)

- Project creation limits by plan.
- AI operation availability by plan/entitlement.
- Usage allowance enforcement.
- Administrative restrictions.

### Note on P00 Discrepancy

P00 documented "Free has 3 projects". Current source code confirms **Free = 1 project**, **Starter = 3 projects**. The current implementation is correct; P00 documentation was inaccurate. This is corrected in this architecture.

## Security Architecture

### Server/Client Boundaries

- Import protection enforced at build time (vite.config.ts `importProtection`).
- Browser bundles cannot import: `pg`, `drizzle-orm`, `drizzle-kit`, `pg-boss`, `better-auth`, `pino`, `midtrans-client`, `ai`, `@ai-sdk/openai-compatible`, `src/server/**`, `src/db/**`, `worker/**`.
- SSR gets fresh QueryClient per request.

### Trust Boundaries

- Server-only credentials (DB, AI, payment) never reach client bundles.
- Generated HTML is untrusted: Design documents render in `sandbox=""` iframes.
- Editing uses `allow-scripts` only, never `allow-same-origin`.
- Every iframe `postMessage` validated with Zod schemas: source window, session, project, artifact, version, screen must match.
- External/model-generated JSON validated with schema parsing.

### Data Sensitivity

| Category              | Sensitivity | Handling                       |
| --------------------- | ----------- | ------------------------------ |
| Credentials / secrets | Critical    | Server-only, never in logs     |
| Session tokens        | Critical    | Server-only, HTTP-only cookies |
| Project content       | Sensitive   | Not in telemetry               |
| Provider API keys     | Critical    | Server-only                    |
| Payment information   | Critical    | Never stored; Midtrans handles |
| Usage/analytics       | Internal    | May appear in admin            |

## Confirmed Infrastructure Requirements

| Component        | Status                      | Phase                                 |
| ---------------- | --------------------------- | ------------------------------------- |
| PostgreSQL       | Dormant                     | P02                                   |
| Drizzle ORM      | Dormant                     | P02                                   |
| Better Auth      | Active (OAuth + sessions)   | P03                                   |
| 9Router / AI SDK | Dormant                     | P06                                   |
| pg-boss          | Dormant                     | P06 (worker foundations) / P11 (full) |
| Midtrans         | Dormant                     | P12                                   |
| Pino             | Dormant                     | P14                                   |
| Sentry           | Partially active (dev only) | P14                                   |
| Caddy            | Planned                     | P14                                   |

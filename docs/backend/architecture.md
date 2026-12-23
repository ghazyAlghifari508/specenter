# Specenter — Backend Architecture

## Verified Product Scope (P01)

### CONFIRMED ACTIVE Capabilities

| Capability                                                             | Entry Point                                                     | Evidence Classification                           |
| ---------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------- |
| Public application (landing, pricing, changelog, help, contact, legal) | `src/routes/_public/`                                           | CONFIRMED ACTIVE                                  |
| Authentication (login, register)                                       | `src/routes/login.tsx`, `src/routes/register.tsx`               | CONFIRMED ACTIVE (P03: Better Auth)               |
| Onboarding                                                             | `src/routes/onboarding.tsx`                                     | CONFIRMED ACTIVE (P03: server-backed)             |
| Account settings                                                       | `src/routes/_user/settings/`                                    | CONFIRMED ACTIVE (mock)                           |
| Project management (CRUD, lifecycle, dashboard)                        | `src/routes/_user/_dashboard/`, `src/routes/_user/projects/`    | CONFIRMED ACTIVE                                  |
| Discovery / Idea analysis                                              | `src/routes/_user/projects/$projectId/discovery.tsx`            | CONFIRMED ACTIVE                                  |
| Tech Stack recommendation                                              | `src/routes/_user/projects/$projectId/tech-stack.tsx`           | CONFIRMED ACTIVE                                  |
| Feature Canvas (graph-based)                                           | `src/routes/_user/projects/$projectId/features.tsx`             | CONFIRMED ACTIVE                                  |
| Wireframe (embedded in Features workspace)                             | `src/features/wireframe/` (consumed by feature-canvas-page.tsx) | CONFIRMED ACTIVE                                  |
| PRD / Specification                                                    | `src/routes/_user/projects/$projectId/prd.tsx`                  | CONFIRMED ACTIVE                                  |
| Acceptance Criteria                                                    | `src/routes/_user/projects/$projectId/ac.tsx`                   | CONFIRMED ACTIVE                                  |
| Design                                                                 | `src/routes/_user/projects/$projectId/design.tsx`               | CONFIRMED ACTIVE                                  |
| Build / Tasks                                                          | `src/routes/_user/projects/$projectId/tasks.tsx`                | CONFIRMED ACTIVE                                  |
| Export                                                                 | `src/routes/_user/projects/$projectId/export.tsx`               | CONFIRMED ACTIVE                                  |
| Workspace Assistant (composer)                                         | `src/features/project-assistant/`                               | CONFIRMED ACTIVE                                  |
| Billing & subscription                                                 | `src/routes/_user/settings/billing.tsx`, billing routes         | CONFIRMED ACTIVE (server billing; mock test-only) |
| Admin panel                                                            | `src/routes/admin/`                                             | CONFIRMED ACTIVE (mock)                           |
| Pricing page                                                           | `src/routes/_public/pricing.tsx`                                | CONFIRMED ACTIVE                                  |
| Generation pipeline (mock)                                             | `src/services/mock/*-generation.ts`                             | CONFIRMED ACTIVE (mock)                           |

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
- **Current:** PostgreSQL is authoritative for auth/accounts (P03), project identity/ownership/metadata/lifecycle (P04), Discovery/Tech Stack artifacts (P05), AI execution/usage records (P06), Feature Canvas/Wireframe/Initial PRD Handoff (P07), canonical Spec and Acceptance Criteria documents with immutable version history (P08), canonical Design Direction, Design content, independent layout state and immutable Design versions (P09), and canonical Build plan, implementation progress, layout and immutable Build versions (P10). Deferred workspace artifacts that remain browser-local are limited to assistant conversations/proposals, unaccepted Build Assistant metadata, prototype CLI state, and their transitional previews under `specenter.project-artifacts.v1`; retired P05/P07/P08/P09/P10 fields in legacy overlays are ignored and preserved raw. Legacy prototype libraries (`specenter.mock-projects.*`) are untouched (UD06 unresolved).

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

| Domain                  | Responsibility                                                  | Owned Data                                          | Implementation Phase |
| ----------------------- | --------------------------------------------------------------- | --------------------------------------------------- | -------------------- |
| **Auth & Account**      | Authentication, session management, account profile, onboarding | Users, sessions, accounts, OAuth links              | P03                  |
| **Project Management**  | Project CRUD, lifecycle, ownership, planning stages             | Projects                                            | P04                  |
| **Discovery**           | Adaptive Q&A, idea analysis, confirmed context                  | Discovery drafts, confirmed context                 | P05                  |
| **Tech Stack**          | Stack recommendation, selection, compatibility                  | Tech stack drafts, selections                       | P05                  |
| **Feature Canvas**      | Feature/subfeature hierarchy, graph layout, wireframe           | Feature graph, wireframe state                      | P07                  |
| **PRD & AC**            | Document editing, version history, generation                   | PRD documents, AC documents, versions               | P08                  |
| **Design**              | Screen-based design, HTML artifact, editing                     | Design artifacts, screens, proposals                | P09                  |
| **Build**               | Task decomposition, dependencies, kanban, canvas                | Task plans, tasks, phases                           | P10                  |
| **Workspace Assistant** | Composer, proposals, conversation history                       | Conversations, proposals                            | P08–P10              |
| **AI Execution**        | Operation registration, provider dispatch, output validation    | Execution records, operation metadata               | P06                  |
| **Billing & Usage**     | Subscriptions, usage accounting, plan enforcement               | Subscriptions, payment orders, usage periods/ledger | P12                  |
| **Admin**               | User management, operational oversight                          | (Derived from authoritative data)                   | P13                  |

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

### Implemented P06 Surface

- Server-only AI gateway: `src/server/ai/config.ts`, `provider.ts`, `execution.ts`, `runtime.ts`, `errors.ts`, `usage.ts` (real 9Router OpenAI-compatible provider, structured/streaming boundaries, bounded attempts, cancellation, safe error normalization, usage normalization).
- Operation tracking: `execution_operations`, `execution_operation_attempts`, `usage_records` (`src/db/schema/ai.ts`, migrations `drizzle/0004_last_santa_claus.sql` and `drizzle/0005_ai_worker_inputs.sql`); server stores in `src/server/ai/operations-store.ts`, interactive orchestration in `operation-runner.ts`, authenticated status/cancellation in `operation-control.ts`.
- Discovery and Tech Stack execution handlers: `src/server/ai/discovery-operations.ts`, `discovery-prompts.ts`, `discovery-schemas.ts`, `tech-stack-operations.ts` with canonical context/freshness resolution in `context.ts` and access/operational safeguards in `access-policy.ts`.
- Authenticated transport: server functions in `src/services/ai-functions.ts` (dynamic server-only imports); runtime adapters `src/services/discovery-client.ts` (`serverDiscoveryService`) and `src/services/tech-stack-client.ts` (`serverTechStackService`) replace runtime mocks for Discovery and Tech Stack recommendations. Feature Generation remains explicitly prototype until P07.
- Worker foundation: standalone `worker/index.ts` (`pnpm worker`) → `worker-entry.ts` / `worker-runtime.ts` / `worker-handler.ts`, pg-boss queue `ai-operation-execute`, minimal `{ operationId }` payloads, validated `executable_input` on the operation row, cancellation monitor, bounded concurrency, graceful shutdown. Web process never starts the worker.
- Security: transient input caps (256 KiB), 3 active operations per account (interim operational safeguard, not commercial quota), ownership predicates, stale-context rejection, prompt-injection data boundaries, no raw provider response/credential exposure. P12 can attach authoritative commercial entitlements at `evaluateAiOperationAccess`.
- Details: `docs/backend/ai-execution.md`, `worker/README.md`, `docs/backend/phases/P06.md`.

### Implemented P08 Surface

- Canonical Spec/AC storage (`src/db/schema/workspace.ts`; migrations `drizzle/0007_wet_puma.sql`, `drizzle/0008_big_psynapse.sql`): `prd_documents`, `prd_versions`, `ac_documents`, `ac_versions` with project ownership FKs, unique document-per-project and version-sequence constraints, partial unique generation-acceptance identities, and integer write revisions.
- Durable real generation: operation types `spec.generate-document` and `ac.generate-criteria` executed by the existing worker (`src/server/ai/spec-generation.ts`, `ac-generation.ts`, `spec-operations.ts`, `ac-operations.ts`; dispatch in `worker-handler.ts`). Canonical planning sources and Spec revisions are resolved server-side; browser documents are never authoritative.
- Trusted prompt and output boundaries: server-only system prompts; bounded model outline schemas converted deterministically into editor JSON; editor-compatibility, safety and bounds validation (`src/features/prd/domain/document-validation.ts`); AC scenario/rule and reference validation.
- Server-authoritative acceptance: `src/server/projects/spec-store.ts` and `ac-store.ts` accept only successful stored operations in one owner-scoped transaction, creating the current document and its initial immutable version atomically with idempotent duplicate handling.
- Canonical editing and history: strict save/checkpoint/proposal/restore contracts (`src/schemas/workspace.ts`, `src/server/projects/workspace-operations.ts`, transport in `project-functions.ts`), write-revision concurrency, immutable versions, drift tracking, and detail/list projections (`workspace-records.ts`).
- Generation integration: production adapters `src/services/spec-generation-client.ts`/`ac-generation-client.ts`; durable start/status/recovery/acceptance in `src/features/generation/generation-manager.ts`; SessionStorage is no longer proof of Spec/AC operation existence.
- Overlay retirement: Spec/AC documents, versions, generation results and P08 freshness fields are no longer read from LocalStorage; deferred conversations, Design, Build and assistant state remain.
- Details: `docs/backend/workspace-persistence.md`, `docs/backend/phases/P08.md`.

### Implemented P09 Surface

- Canonical Design storage (`src/db/schema/design.ts`; migration `drizzle/0009_shocking_martin_li.sql`): `design_directions` (current validated direction, semantic revision, write revision), `design_artifacts` (current content version, content revision, independent content/layout write revisions, direction snapshot, source provenance, content screens, layout JSONB) and `design_versions` (immutable historical content snapshots with direction and exact source references, partial-unique generation acceptance identity).
- Real durable Design generation: operation type `design.generate-screens` (`src/server/ai/design-generation.ts`, `design-operations.ts`; dispatch in `worker-handler.ts`). Canonical Spec, AC, Feature Canvas, applicable Wireframe and Design Direction are resolved server-side with AC/Spec freshness rules; the browser never supplies source content.
- Trusted prompt and bounded multi-call pipeline: a validated screen manifest followed by per-screen HTML generation with concurrency 2, a shared operation deadline, a global provider-call budget and shared attempt/usage accounting. No prototype HTML fallback.
- HTML safety boundary: parser-based allowlist, CSS and URL validation, DOM/size bounds (`src/features/design/domain/html-safety.ts`), applied to generated, manually edited, proposed and restored HTML alongside the existing sandboxed iframe isolation and trusted editing bridge.
- Server-authoritative acceptance and canonical editing: `src/server/projects/design-store.ts` accepts only successful stored operations in one transaction (project → Spec → AC → Direction → artifact lock order), creates the artifact, initial layout and initial version together, and provides independent content/layout mutations, checkpoints, proposal application, restoration and version retrieval.
- Runtime integration: production adapter `src/services/design-generation-client.ts`; durable start/status/recovery/acceptance in `generation-manager.ts`; SessionStorage no longer proves Design operation existence.
- Overlay retirement: Design content, direction, layout, history and generation provenance are no longer LocalStorage authority; deferred Design Assistant proposal metadata remains.
- Details: `docs/backend/design-persistence.md`, `docs/backend/phases/P09.md`.

### Implemented P10 Surface

- Canonical Build storage (`src/db/schema/build.ts`; migration `drizzle/0010_familiar_meggan.sql`): `task_artifacts` (current plan content, implementation progress and layout with independent integer write revisions, captured source provenance, optional review acknowledgment) and `task_versions` (immutable snapshots with historical provenance, partial-unique generation and proposal identities).
- Real durable Build generation: operation type `build.generate-plan` (`src/server/ai/build-generation.ts`, `build-operations.ts`; dispatch in `worker-handler.ts`). Canonical Spec, AC, Feature Canvas, accepted Tech Stack and applicable Design are resolved server-side with AC/Spec freshness rules and the existing coverage/validity preconditions; the browser never supplies source content.
- Trusted prompt and bounded model contract: adaptive phases/tasks with temporary keys; the server constructs identities, display numbers, ordering, initial status, layout and provenance, then validates every reference and the complete dependency graph (`src/features/tasks/domain/generation/`).
- Server-authoritative acceptance: `src/server/projects/build-store.ts` accepts only successful stored operations in one transaction (project → Spec → AC → Design where applicable → Build), creates the artifact, initial layout and initial version together, and is idempotent without resetting later edits.
- Canonical workspace mutations: narrow plan/progress/layout operations with independent revision preconditions, immutable checkpoints, proposal application, restoration, owner-scoped version retrieval and derived `tasksNeedsReview`.
- Runtime integration: production adapter `src/services/build-generation-client.ts`; durable start/status/recovery/acceptance in `generation-manager.ts`; SessionStorage no longer proves Build operation existence.
- Overlay retirement: Build plan, progress, layout, history, generation result and freshness are no longer LocalStorage authority; deferred Build conversations/proposals/CLI simulation remain.
- Details: `docs/backend/build-persistence.md`, `docs/backend/phases/P10.md`.

### Implemented P11 Surface

- Execution ownership and fencing (`src/server/ai/operations-store.ts`, schema in `src/db/schema/ai.ts`, migration `drizzle/0011_material_night_nurse.sql`): atomic claim with owner identity, fencing generation, database-timed lease and heartbeat timestamp. Attempt creation, lease renewal, success, failure and terminal cancellation require the current authority.
- Idempotent durable dispatch (`src/server/ai/queue.ts`, `durable-operations.ts`): the pg-boss job id is the operation id; the operation row is the dispatch intent with bounded dispatch attempts. No cross-store transaction is claimed.
- Orphan detection and reconciliation (`src/server/ai/recovery-store.ts`, `recovery.ts`): bounded indexed scans, row-locked recovery transitions, safe requeue only before any provider attempt, conservative interruption after ambiguous provider execution, cancellation-orphan finalization, abandoned-attempt reconciliation with unknown usage, and a server-only operational read model.
- Recovery coordinator lifecycle (`src/server/ai/recovery.ts`, `worker-runtime.ts`, `worker-entry.ts`): started by the standalone worker, initial cycle plus periodic cycles, in-process non-overlap, database-level cross-process correctness, bounded backoff, clean shutdown.
- Worker lifecycle: readiness distinct from process liveness, draining state, `offWork` before graceful stop, provider abort on shutdown deadline, nonterminal handoff to recovery, idempotent stop.
- Configuration (`src/server/ai/reliability-config.ts`): validated lease/heartbeat/recovery/dispatch/shutdown defaults with optional environment overrides.
- Details: `docs/backend/execution-recovery.md`, `docs/backend/phases/P11.md`.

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

- TanStack Start server functions for direct UI-to-server operations (`src/services/project-functions.ts`, `src/services/ai-functions.ts`; dynamic server-only imports).
- Server routes for webhook endpoints (Midtrans).
- P06 SSE streaming transport helper: `createAiStreamResponse()` in `src/server/ai/streaming-transport.ts` for operation-specific authenticated streaming routes. No generic client-prompt proxy exists; P06 has no UI streaming consumer yet.
- Internal server-only functions for worker-orchestrated operations; dedicated pg-boss worker process.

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
- PRD: `documentRevision`, `meaningfulRevision`, `writeRevision` (integer), source discovery/stack/feature revisions, immutable `prd_versions` identity (P08)
- AC: semantic `revision`, `writeRevision` (integer), source PRD revisions, immutable `ac_versions` identity (P08)
- Design: `versionId`, `contentRevision`, `writeRevision` (content), `layoutRevision` (layout), `designDirection` revision, `sourceReferences`, immutable `design_versions` identity (P09)
- Build: `planRevision`/`progressRevision` domain identities, `planWriteRevision`/`progressWriteRevision`/`layoutRevision` integers, `sourceReferences`, immutable `task_versions` identity (P10)
- Project-level: `updatedAt`, `expectedUpdatedAt`

### Content vs. Presentation Updates

Design distinguishes:

- `saveDesignContentRow`: Changes screen HTML, advances `versionId` and `writeRevision`, requires `baseVersionId` + `expectedWriteRevision`
- `saveDesignLayoutRow`: Changes frame position/device and canvas viewport/selection only, advances only `layoutRevision`

Layout-only changes do not affect content revisions or downstream generation validity, create no history or usage, and do not bump the project metadata revision.

### Conflict Response

- Stale mutation → reject with `outdated` or conflict error.
- Delayed generation result → source revision check prevents overwriting newer user edits.
- Multiple tabs → revision check ensures last-write-wins with staleness detection.

## AI Execution Architecture

### Operation Classification (P06 implemented)

| Category              | Operations                                                                                                                                                                                  | Streaming                                    | Durability                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Short structured      | Discovery idea analysis (`discovery.analyze-idea`, account-scoped), adaptive/follow-up questions, single/recommend-all answers, Tech Stack recommendation/category retry                    | No (UI consumes final validated objects)     | Synchronous operation tracking; `tech-stack.recommend-stack` also supports durable worker mode |
| Durable worker-backed | `tech-stack.recommend-stack`, `tech-stack.generate-features` (P07), `spec.generate-document` and `ac.generate-criteria` (P08), `design.generate-screens` (P09), `build.generate-plan` (P10) | No                                           | pg-boss job + durable result/status/cancellation + canonical acceptance                        |
| Interactive streaming | Future assistant operations (P08–P10, assistant remains transitional)                                                                                                                       | Reusable boundary implemented; live verified | Must survive navigation in future phases                                                       |
| Local deterministic   | Discovery baseline questions/sequence/reconciliation, Tech Stack compatibility, proposal review, export                                                                                     | No                                           | N/A                                                                                            |

P07 Feature Generation and P08 Spec/AC Generation register worker operations, wait for the persisted result, and accept it through a separate owner-scoped project transaction. P09 Design Generation does the same with a bounded multi-call pipeline. See [P07](phases/P07.md), [P08](phases/P08.md) and [P09](phases/P09.md).

### Execution Lifecycle

```
Server function / worker job → authenticateAiInput / worker pre-claim validation
  → canonical project + source revision context
  → register/load execution_operations row (idempotent by operationId + fingerprint)
  → atomic claim (queued → running) + execution ownership (owner, fencing generation, lease)
  → executeStructured with one bounded attempt budget, cancellation signal, hooks
  → schema + domain validation + canonical freshness re-check
  → fenced atomic terminal state (succeeded/failed/cancelled) + per-attempt usage
  → client applies validated result only through existing P05 save/complete operations
  → recovery coordinator resolves orphaned nonterminal operations without the browser
```

No AI operation writes `projects.discovery_draft`, `confirmed_discovery`,
`tech_stack_draft`, or `feature_generation_handoff` directly.

### Worker foundations (P06) and reliability (P11)

- Dedicated standalone worker process (`pnpm worker`) using pg-boss v12 with its own `pgboss` schema; never started by `pnpm dev`.
- Queue `ai-operation-execute` with minimal `{ operationId }` payload, `retryLimit: 0`, bounded expiration, concurrency 2.
- Validated `executable_input` stored on the server-owned operation row; canonical context reloaded and freshness verified by the worker.
- Durable result/status retrieval and owner-scoped cancellation (`getAiOperationStatusFn`, `cancelAiOperationFn`).
- Atomic attempt budget/usage accounting shared by interactive and worker paths; AI SDK retries disabled.
- Cancellation monitor observes persisted cancellation requests while running; active provider request aborted best-effort.
- Graceful SIGINT/SIGTERM shutdown drains/stops pg-boss, then closes the application pool once. P11 adds draining readiness, `offWork` before the graceful stop, and leaves interrupted operations to recovery.
- P11 adds execution ownership with fencing, lease heartbeat, bounded dispatch reconciliation, orphan recovery, interrupted-operation finalization and an in-worker recovery coordinator. See [execution-recovery.md](execution-recovery.md).

## Usage and Entitlement Architecture

### Usage Measurements (Foundation)

| Measurement                                           | Purpose                   | Storage (P06 implemented)                                            |
| ----------------------------------------------------- | ------------------------- | -------------------------------------------------------------------- |
| Operation type                                        | Accounting classification | `execution_operations`, `usage_records`                              |
| Execution count / attempts                            | Volume tracking           | `execution_operations.attempt_count`, `execution_operation_attempts` |
| Provider tokens (input/output/total/cached/reasoning) | Cost analysis             | per-attempt fields on attempts + `usage_records`                     |
| Model identity                                        | Tier tracking             | `execution_operations.model_id`, attempts, usage                     |
| Account + project identity                            | Ownership                 | `usage_records.account_id` / optional `project_id`                   |
| Execution status/outcome                              | Validity                  | operation status, attempt status, usage outcome                      |
| Timestamps/duration                                   | Period tracking           | operation/attempt/usage timestamps + `duration_ms`                   |

Unknown usage stays null/`missing`/`unknown`; usage is idempotent per attempt (`ux_usage_records_attempt_id`). No commercial credit conversion or balances exist (UD02 unresolved). `summarizeAccountUsage()` is the internal query boundary for P12.

### Plan Structure (Current)

| Plan    | Project Limit | AI Agent | Extra Usage | Monthly Allowance |
| ------- | ------------- | -------- | ----------- | ----------------- |
| Free    | 1             | No       | No          | 100               |
| Starter | 3             | No       | No          | 100               |
| Pro     | Unlimited     | Yes      | Yes         | 100               |
| Max     | Unlimited     | Yes      | Yes         | 250               |

### Entitlement Enforcement (Foundational, P06)

- `evaluateAiOperationAccess()` (`src/server/ai/access-policy.ts`) checks the active authenticated account, project ownership/deletion, an authoritative entitlement hook (currently no server subscription source → null), and an interim 3-active-operation operational safeguard.
- P12 attaches the authoritative entitlement resolver at this boundary (`resolveAccountEntitlements` from canonical PostgreSQL billing). No mock browser billing is trusted and no paid-plan quota is fabricated; commercial usage enforcement stays disabled until UD01/UD02/UD03/UD09 are approved. See [billing.md](billing.md).
- A reserved future entitlement hook exists; no P06 feature is gated by fabricated commercial limits.

### Note on P00 Discrepancy

P00 documented "Free has 3 projects". Current source code confirms **Free = 1 project**, **Starter = 3 projects**. The current implementation is correct; P00 documentation was inaccurate. This is corrected in this architecture.

## Security Architecture

### Server/Client Boundaries

- Import protection enforced at build time (vite.config.ts `importProtection`).
- Browser bundles cannot import: `pg`, `drizzle-orm`, `drizzle-kit`, `pg-boss`, `better-auth`, `pino`, `midtrans-client`, `ai`, `@ai-sdk/openai-compatible`, `src/server/**`, `src/db/**`, `worker/**`.
- SSR gets fresh QueryClient per request.

### Trust Boundaries

- Server-only credentials (DB, AI, payment) never reach client bundles.
- Generated HTML is untrusted: Design documents render in `sandbox=""` iframes and pass parser-based allowlist/CSS/bounds validation before persistence (`src/features/design/domain/html-safety.ts`).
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

| Component        | Status                                                   | Phase                                 |
| ---------------- | -------------------------------------------------------- | ------------------------------------- |
| PostgreSQL       | Dormant                                                  | P02                                   |
| Drizzle ORM      | Dormant                                                  | P02                                   |
| Better Auth      | Active (OAuth + sessions)                                | P03                                   |
| 9Router / AI SDK | Dormant                                                  | P06                                   |
| pg-boss          | Dormant                                                  | P06 (worker foundations) / P11 (full) |
| Midtrans         | Active (sandbox; real checkout + verified notifications) | P12                                   |
| Pino             | Dormant                                                  | P14                                   |
| Sentry           | Partially active (dev only)                              | P14                                   |
| Caddy            | Planned                                                  | P14                                   |

## P13 Administrative Architecture

- **Authorization:** `src/server/admin/authorization.ts` is the only administrative authorization boundary. It derives the administrator from the session and PostgreSQL on every request; browser identity fields in the legacy `AdminService` contracts are not forwarded.
- **Transport:** `src/services/admin-functions.ts` exposes narrow `createServerFn` endpoints with strict input schemas. Expected failures return `AdminTransportResult` unions from `src/schemas/admin.ts`; `src/services/admin-client.ts` implements `AdminService` over them. No generic endpoint accepts table names, SQL, arbitrary patches or arbitrary operation types.
- **Read models:** `src/server/admin/*` projects canonical tables (`accounts`, Better Auth identity, `projects`, `subscriptions`, `payment_orders`, `execution_operations`, `usage_records`, `usage_periods`, `admin_audit_events`, `account_restrictions`, `worker_health`). No production `AdminDataset` is constructed.
- **Mutations:** restrictions and audit commit in one transaction; provider reconciliation runs outside a transaction and persists its outcome afterwards; AI redrive reuses the P11 idempotent dispatch path.
- **Server-only boundary:** every admin store imports `@tanstack/react-start/server-only`; the client imports only schemas, functions and the client service.
- **Presentation:** the existing admin shell, pages, tables, dialogs and filters are preserved; only data sources and unavailable-action states changed.

Full reference: [administration.md](administration.md).

## P14 Production Server Entry

- `src/server.ts` wraps the TanStack Start handler with two cross-cutting responsibilities: minimal public liveness/readiness endpoints (`/api/health`, `/api/ready`) and baseline security headers (CSP with documented exceptions, nosniff, frame denial, referrer and permissions policies, HTTPS-only HSTS).
- Readiness validates the classified production configuration (`src/server/config/production.ts`) and performs a bounded database probe through the shared pool. Detailed health stays behind administrative authorization.
- Contact delivery is a server-only boundary (`src/server/contact/`) exposed through `src/services/contact-functions.ts`; the client imports only the contract and the transport adapter. Vite import protection enforces the boundary.
- Production tooling: `scripts/build.mjs` (deterministic production JSX transform), `scripts/migrate.mjs` (controlled migration entry), `scripts/backup-db.mjs`, `scripts/restore-db.mjs` and `scripts/p14-backup-drill.mjs`.
- Deployment assets: `infrastructure/Dockerfile`, `compose.yml` and `Caddyfile`; operational documentation in [deployment.md](deployment.md), [security.md](security.md), [operations.md](operations.md), [backup-restore.md](backup-restore.md) and [release-readiness.md](release-readiness.md).

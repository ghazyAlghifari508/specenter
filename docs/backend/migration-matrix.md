# Specenter — Mock-to-Real Migration Matrix (P01 Updated)

Every confirmed production-relevant runtime mock requiring replacement, with assigned target phase.

---

## Runtime Mocks Requiring Replacement

| ID  | Domain                | Source                                                                                               | Consumers                                                                     | Current Behavior                                                                                                                                                                                                                                                                                                                                                                                | Current Storage                                                                                                                                                                                           | Existing Contract                                                                         | Replacement                                                                                      | Dependencies                              | Target Phase                   | Acceptance Criteria                                                               | Evidence                                                                               |
| --- | --------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| M01 | Auth                  | `src/services/mock/auth.ts` — `createMockAuthService` (removed in P03)                               | Login/Register routes, session store                                          | Returns fixture users for Google/GitHub; simulated delays and error outcomes                                                                                                                                                                                                                                                                                                                    | Memory (fixture objects)                                                                                                                                                                                  | `AuthService` interface in `src/services/account.ts`                                      | **MIGRATED (P03)** Better Auth with real Google OAuth and GitHub OAuth                           | PostgreSQL (P02), Better Auth (P03)       | P03                            | Real OAuth redirects, session creation, token exchange                            | `src/server/auth/index.ts`, `src/lib/auth-client.ts`, `docs/backend/authentication.md` |
| M02 | Session               | `src/stores/mock-session.ts` — `useMockSessionStore` (removed in P03)                                | All authenticated routes, hydration hook                                      | Zustand store with localStorage persistence for mock user session                                                                                                                                                                                                                                                                                                                               | localStorage (`specenter.mock-session.v1`)                                                                                                                                                                | `MockSessionState` type                                                                   | **MIGRATED (P03)** Better Auth real session                                                      | Auth (M01)                                | P03                            | Real session hydration from Better Auth                                           | `src/lib/auth-client.ts`, `src/services/auth-client-adapter.ts`                        |
| M03 | Projects              | `src/services/project-client.ts`                                                                     | Project library and workspace hooks                                           | **PARTIALLY MIGRATED:** Project CRUD and initial planning persist through P07; P08 adds canonical Spec/AC documents and versions; P09 adds canonical Design Direction, content, layout and versions; P10 adds canonical Build plan, progress, layout and versions. Workspace Assistant conversations and proposals are canonical in `projects.assistant_state` with `assistant_write_revision`. | `projects`, `prd_documents`, `prd_versions`, `ac_documents`, `ac_versions`, `design_directions`, `design_artifacts`, `design_versions`, `task_artifacts`, `task_versions`, and `projects.assistant_state` | `ProjectService`                                                                          | Canonical Discovery, Tech Stack, Feature Canvas, Initial PRD Handoff, Spec, AC, Design and Build | PostgreSQL, authenticated account         | P04/P05/P07, remainder P08–P10 | Ownership, lifecycle, artifact revisions and atomic planning transitions          | `src/server/projects/workspace-operations.ts`, [P10](phases/P10.md)                    |
| M04 | Account               | `src/services/mock/account.ts` — `createMockAccountService` (removed in P03)                         | Settings/Account page, profile hooks                                          | Profile read/update/delete against localStorage session                                                                                                                                                                                                                                                                                                                                         | localStorage (session record)                                                                                                                                                                             | `AccountService` interface in `src/services/account.ts`                                   | **MIGRATED (P03)** Real account persistence linked to auth                                       | PostgreSQL (P02), Auth (P03)              | P03                            | Profile read/update; account deletion deferred (D29)                              | `src/server/account-lifecycle.ts`, `src/services/auth-functions.ts`                    |
| M05 | Discovery             | `src/services/discovery-client.ts`                                                                   | Discovery flow and idea analysis                                              | **MIGRATED:** Canonical Discovery and real provider execution                                                                                                                                                                                                                                                                                                                                   | `projects.discovery_draft` and `confirmed_discovery`                                                                                                                                                      | `DiscoveryService`                                                                        | Owner-scoped persistence and validated structured output                                         | PostgreSQL, auth, AI gateway              | P05/P06                        | Validated drafts and confirmed requirements                                       | `src/server/projects/planning-store.ts`, [P06](phases/P06.md)                          |
| M06 | Tech Stack            | `src/services/tech-stack-client.ts`                                                                  | Tech Stack selection and Feature Generation                                   | **MIGRATED:** Real recommendations and durable Feature Generation. Compatibility stays deterministic.                                                                                                                                                                                                                                                                                           | `projects.tech_stack_draft` and `feature_generation_handoff`, operation and usage tables                                                                                                                  | `TechStackService`                                                                        | Authenticated provider execution and canonical generation acceptance                             | PostgreSQL, auth, AI gateway, pg-boss     | P05/P06/P07                    | Canonical source validation, durable execution and atomic acceptance              | `src/server/ai/feature-generation.ts`, [P07](phases/P07.md)                            |
| M07 | PRD Generation        | `src/services/mock/prd-generation.ts` — `createMockPrdGenerationService`                             | PRD generation after Feature Canvas                                           | **MIGRATED (P08):** Real durable AI Spec generation with canonical acceptance and persistence. The prototype adaptive pipeline remains only for isolated fixtures/tests.                                                                                                                                                                                                                        | `prd_documents`, `prd_versions`, `execution_operations`                                                                                                                                                   | `PrdGenerationService` interface in `src/services/prd-generation.ts`                      | Real AI-based PRD generation                                                                     | AI Gateway (P06), Features (P07)          | P08                            | Real PRD generation with AI                                                       | `services/spec-generation-client.ts`                                                   |
| M08 | AC Generation         | `src/services/mock/acceptance-criteria-generation.ts`                                                | AC generation after PRD commit                                                | **MIGRATED (P08):** Real durable AI AC generation grounded in the canonical Spec, with canonical acceptance and persistence. Prototype generation remains only for isolated fixtures/tests.                                                                                                                                                                                                     | `ac_documents`, `ac_versions`, `execution_operations`                                                                                                                                                     | `AcceptanceCriteriaGenerationService` in `src/services/acceptance-criteria-generation.ts` | Real AI-based AC generation                                                                      | AI Gateway (P06), PRD (P08)               | P08                            | Real AC generation with AI                                                        | `services/ac-generation-client.ts`                                                     |
| M09 | Design Generation     | `src/services/mock/design-generation.ts`                                                             | Design generation after AC commit                                             | **MIGRATED (P09):** Real durable multi-call AI Design generation through the existing 9Router gateway and worker, with canonical acceptance and PostgreSQL persistence. The prototype pipeline remains only for isolated fixtures/tests.                                                                                                                                                        | `design_directions`, `design_artifacts`, `design_versions`, `execution_operations`                                                                                                                        | `DesignGenerationService` in `src/services/design-generation.ts`                          | Real AI-based design generation                                                                  | AI Gateway (P06), AC (P08)                | P09                            | Real design generation with AI                                                    | `src/services/mock/design-generation.ts`                                               |
| M10 | Task Generation       | `src/services/mock/task-generation.ts`                                                               | Task/Build generation                                                         | **MIGRATED (P10):** Real durable AI Build plan generation through the existing 9Router gateway and worker, with canonical PostgreSQL acceptance and workspace persistence. The prototype generator remains only for isolated fixtures/tests.                                                                                                                                                    | `task_artifacts`, `task_versions`, `execution_operations`                                                                                                                                                 | `TaskGenerationService` in `src/services/task-generation.ts`                              | Real AI-based task generation                                                                    | AI Gateway (P06), Design (P09)            | P10                            | Real task generation with AI                                                      | `src/services/build-generation-client.ts`, [P10](phases/P10.md)                        |
| M11 | PRD Assistant         | `src/services/mock/prd-assistant.ts` — `createMockPrdAssistantService`                               | PRD workspace assistant (composer)                                            | **MIGRATED (P15):** Real server-backed contextual Assistant through `workspace.assist`; validated structured proposals, canonical conversation persistence, ownership, usage and revision checks. The deterministic mock remains test-only.                                                                                                                                                     | `projects.assistant_state`                                                                                                                                                                                | `PrdAssistantService` in `src/services/prd-assistant.ts`                                  | Real AI-powered PRD assistant                                                                    | AI Gateway (P06), PRD (P08)               | P08                            | Real AI responses for PRD edits                                                   | `src/services/mock/prd-assistant.ts`                                                   |
| M12 | AC Assistant          | `src/services/mock/ac-assistant.ts`                                                                  | AC workspace assistant                                                        | **MIGRATED (P15):** Real server-backed contextual Assistant through `workspace.assist`; validated structured proposals, canonical conversation persistence, ownership, usage and revision checks. The deterministic mock remains test-only.                                                                                                                                                     | Memory                                                                                                                                                                                                    | `AcAssistantService` in `src/services/ac-assistant.ts`                                    | Real AI-powered AC assistant                                                                     | AI Gateway (P06), AC (P08)                | P08                            | Real AI responses for AC edits                                                    | `src/services/mock/ac-assistant.ts`                                                    |
| M13 | Design Assistant      | `src/services/mock/design-assistant.ts`                                                              | Design workspace assistant                                                    | **MIGRATED (P15):** Real server-backed Design Assistant through `workspace.assist`; proposals apply through the canonical Design mutation boundary, and conversations/proposals persist in `projects.assistant_state`. The deterministic mock remains test-only.                                                                                                                                | `projects.assistant_state`                                                                                                                                                                                | `DesignAssistantService` in `src/services/design-assistant.ts`                            | Real AI-powered design assistant                                                                 | AI Gateway (P06), Design (P09)            | P09                            | Real AI responses for design edits                                                | `src/services/mock/design-assistant.ts`                                                |
| M14 | Task Assistant        | `src/services/mock/task-assistant.ts`                                                                | Task workspace assistant                                                      | **MIGRATED (P15):** Real server-backed Build Assistant through `workspace.assist`; proposals apply through the canonical Build mutation boundary, and conversations/proposals persist in `projects.assistant_state`. The deterministic mock remains test-only.                                                                                                                                  | `projects.assistant_state`                                                                                                                                                                                | `TaskAssistantService` in `src/services/task-assistant.ts`                                | Real AI-powered task assistant                                                                   | AI Gateway (P06), Tasks (P10)             | P10                            | Real AI responses for task edits                                                  | `src/services/mock/task-assistant.ts`                                                  |
| M15 | Billing               | `src/services/mock/billing.ts` — `createMockBillingService`                                          | Billing pages, usage dialogs, checkout                                        | **MIGRATED (P12):** canonical PostgreSQL billing, subscriptions and Midtrans Snap; the localStorage mock is test-only                                                                                                                                                                                                                                                                           | localStorage (`specenter.mock-account-subscriptions.v1`)                                                                                                                                                  | `BillingService` interface in `src/services/billing.ts`                                   | Real Midtrans payment + PostgreSQL billing                                                       | PostgreSQL (P02), Auth (P03)              | P12                            | Real payment processing, subscription lifecycle                                   | `src/services/mock/billing.ts`                                                         |
| M16 | Billing Store         | `src/services/mock/billing-store.ts`                                                                 | Mock billing service                                                          | **MIGRATED (P12):** canonical reads/writes go to PostgreSQL; the localStorage store is test-only                                                                                                                                                                                                                                                                                                | localStorage (`specenter.mock-account-subscriptions.v1`)                                                                                                                                                  | —                                                                                         | PostgreSQL billing tables                                                                        | PostgreSQL (P02)                          | P12                            | —                                                                                 | `src/services/mock/billing-store.ts`                                                   |
| M17 | Admin                 | `src/services/mock/admin.ts` — `createMockAdminService`                                              | Admin routes (overview, users, subs, transactions, plans, ops, health, audit) | **MIGRATED (P13):** canonical server-backed administration (authorized PostgreSQL read models, supported mutations); the localStorage mock is retained only for isolated tests                                                                                                                                                                                                                  | localStorage (`specenter.mock-admin.v1`)                                                                                                                                                                  | `AdminService` interface in `src/services/admin.ts`                                       | Real PostgreSQL queries with admin authorization                                                 | Auth (P03), Projects (P04), Billing (P12) | P13                            | Real admin operations, real data                                                  | `src/services/mock/admin.ts`                                                           |
| M18 | Admin Store           | `src/services/mock/admin-store.ts`                                                                   | Mock admin service                                                            | **MIGRATED (P13):** administrative authority is PostgreSQL; the localStorage store is test-only                                                                                                                                                                                                                                                                                                 | localStorage (`specenter.mock-admin.v1`)                                                                                                                                                                  | —                                                                                         | PostgreSQL admin tables                                                                          | PostgreSQL (P02)                          | P13                            | —                                                                                 | `src/services/mock/admin-store.ts`                                                     |
| M19 | Mock Payment Provider | `src/services/mock/mock-payment-provider.ts`                                                         | Mock billing service                                                          | **MIGRATED (P12):** real Midtrans Snap integration; the simulated provider is test-only                                                                                                                                                                                                                                                                                                         | Memory                                                                                                                                                                                                    | —                                                                                         | Midtrans real payment gateway                                                                    | Midtrans config                           | P12                            | —                                                                                 | `src/services/mock/mock-payment-provider.ts`                                           |
| M20 | Onboarding            | `src/services/mock/onboarding.ts` (removed in P03)                                                   | Onboarding flow                                                               | Mock onboarding preferences                                                                                                                                                                                                                                                                                                                                                                     | localStorage (session)                                                                                                                                                                                    | —                                                                                         | **MIGRATED (P03)** Real onboarding persistence                                                   | Auth (P03)                                | P03                            | Onboarding state persisted                                                        | `src/server/auth/account.ts`, `onboarding_preferences` table                           |
| M21 | Contact               | `src/services/mock/contact.ts` (test-only fixture; production uses `src/services/contact-client.ts`) | Contact form (`src/features/contact/components/contact-form.tsx`)             | **IMPLEMENTED (P14):** Server-side validated, bounded and rate-limited contact submission through a provider-neutral HTTPS delivery adapter. External email delivery requires operator configuration; an unconfigured deployment reports delivery unavailable instead of faking success.                                                                                                        | No browser storage. Optional server-owned delivery webhook configuration.                                                                                                                                 | `ContactSubmissionService` in `src/services/contact.ts`                                   | Real server-side contact submission and delivery boundary                                        | Deployment webhook configuration          | P14                            | Server validation, abuse protection, honest outcomes, no unrestricted email relay | `src/server/contact/*`, `tests/unit/p14-contact.test.ts`                               |
| M22 | CLI Progress          | `src/services/mock/cli-progress.ts`                                                                  | Task CLI integration                                                          | **RETIRED FROM PRODUCTION (P15):** CLI simulation is test-only; no production CLI transport or browser authority remains. No real CLI transport, credential lifecycle or authorization contract is approved, so canonical task progress only records `manual` provenance.                                                                                                                       | Test-only fixture                                                                                                                                                                                         | —                                                                                         | Real CLI agent integration                                                                       | Tasks (P10)                               | P10 (CONDITIONAL)              | Real CLI communication                                                            | `src/services/mock/cli-progress.ts`                                                    |

## Migration Entry Changes (P04)

### M03 Partially Migrated at Operation Level

Migrated to authenticated PostgreSQL persistence (`src/server/project-lifecycle.ts`, `src/services/project-functions.ts`, `src/services/project-client.ts`):

- `listProjects`
- `getProject`
- `createDraftProject` (including atomic initial `discovery_draft`)
- `renameProject`
- `archiveProject`
- `restoreProject`
- `deleteProject` (provisional reversible `deleted_at`; UD04 unresolved)

Remaining `ProjectService` methods still use the explicitly transitional browser-local overlay (`specenter.project-artifacts.v1`) plus narrow server metadata transitions. They are **not** marked complete and are owned by later phases:

| Remaining methods                                                                                   | Artifact domain                                 | Owning phase                |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------- |
| `saveDiscoveryDraft`, `completeDiscovery`                                                           | Discovery persistence/transitions               | P05 (AI analysis P06)       |
| `saveTechStackDraft`, `completeTechStackAndGenerateFeatures`                                        | Tech Stack persistence/transitions              | P05 (AI recommendation P06) |
| `saveFeatureCanvas`                                                                                 | Feature Canvas                                  | P07                         |
| `completeFeaturesAndGeneratePrd`, `savePrdWorkspace`, `completePrdAndGenerateAc`, `saveAcWorkspace` | PRD & AC persistence/transitions                | P08                         |
| `saveDesignGenerationResult`, `updateDesignLayout`, `updateDesignContent`                           | Design artifact persistence                     | P09                         |
| `saveTaskGenerationResult`, `saveTaskWorkspace`                                                     | Build/Task persistence                          | P10                         |
| `saveProjectAssistantState`                                                                         | Assistant conversations/proposals (all targets) | P08–P10                     |

P04 did not mark M05–M14 or other unrelated generation responsibilities complete. `src/services/mock/projects.ts` and `src/services/mock/project-fixtures.ts` remain isolated for tests/prototype fixtures; runtime components default to `serverProjectService`. `specenter.mock-projects.v1`/`v2` legacy data is untouched (UD06 unresolved) and new real accounts are not seeded with fixtures.

## Migration Entry Changes (P05)

### M03 Project Operations — P05 Planning Persistence Added

Migrated to authenticated PostgreSQL persistence (`src/server/projects/planning-store.ts`, `src/services/project-functions.ts`, `src/services/project-client.ts`):

- `saveDiscoveryDraft`
- `completeDiscovery`
- `saveTechStackDraft`
- `completeTechStackAndGenerateFeatures`

The four obsolete transition-only P05 paths (`discovery-draft`, `discovery-completed`, `tech-stack-draft`, `tech-stack-completed`) were removed from `ProjectWorkspaceTransitionSchema` and the runtime transition store. Remaining deferred `ProjectService` methods still use the transitional overlay + narrow server transitions and are owned by P07–P10:

| Remaining methods                                                                                   | Artifact domain                                 | Owning phase |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------ |
| `saveFeatureCanvas`                                                                                 | Feature Canvas                                  | P07          |
| `completeFeaturesAndGeneratePrd`, `savePrdWorkspace`, `completePrdAndGenerateAc`, `saveAcWorkspace` | PRD & AC persistence/transitions                | P08          |
| `saveDesignGenerationResult`, `updateDesignLayout`, `updateDesignContent`                           | Design artifact persistence                     | P09          |
| `saveTaskGenerationResult`, `saveTaskWorkspace`                                                     | Build/Task persistence                          | P10          |
| `saveProjectAssistantState`                                                                         | Assistant conversations/proposals (all targets) | P08–P10      |

### M05 Discovery — Persistence Migrated (P05); AI Generation Migrated (P06)

- **MIGRATED (P05 persistence):** `DiscoveryDraft` and `ConfirmedDiscoveryContext` persist in PostgreSQL (`projects.discovery_draft`, `projects.confirmed_discovery`, `projects.discovery_write_revision`); all six question types, answer metadata, custom/other/exclusive/uncertain/optional semantics, recommendation provenance, conflict resolution, server-constructed confirmed context, and completion rules are validated server-side. Browser-local P05 overlay fields are retired.
- **MIGRATED (P06 AI generation, verified):** `DiscoveryService` idea analysis, adaptive question/follow-up generation, single-answer recommendation, and recommend-all now call the authenticated real-AI boundary (`src/services/discovery-client.ts`, `src/services/ai-functions.ts`, `src/server/ai/discovery-operations.ts`) with real 9Router execution, structured/domain validation, bounded repair/attempts, cancellation, ownership/source freshness checks, persistent operations/attempts/usage. Runtime pages no longer silently fall back to fixtures on execution failure. Deterministic Discovery baseline/question sequencing, answer reconciliation, and reference-mode fixtures remain local deterministic behavior. Real provider verification for all migrated Discovery paths passed in `tests/unit/ai-live-provider.test.ts`.

### M06 Tech Stack — Persistence Migrated (P05); AI Recommendations Migrated (P06); Feature Generation Remains Prototype (P07)

- **MIGRATED (P05 persistence):** `ProjectTechStackDraft`, selections/custom technologies/baseline/compatibility, and `FeatureGenerationHandoff` persist in PostgreSQL (`projects.tech_stack_draft`, `projects.feature_generation_handoff`, `projects.tech_stack_write_revision`); source/content revision checks, static catalog validation, deterministic compatibility validation, handoff consistency/idempotency, and atomic `features` stage transitions are server-authoritative. Static technology catalog remains code-owned.
- **MIGRATED (P06 AI recommendations, verified):** `TechStackService.recommendStack` and `retryCategoryRecommendation` now call real authenticated 9Router structured generation (`src/services/tech-stack-client.ts`, `src/server/ai/tech-stack-operations.ts`) grounded in canonical confirmed Discovery, template category coverage, and static catalog ids; interactive and durable worker-backed execution, category retry isolation, stale-context rejection, and provider-double worker/integration tests passed. Live provider verification passed for interactive recommendation, category retry, and a real worker-backed operation.
- **P07:** Production `generateFeatures` uses the configured provider through pg-boss. Acceptance validates the stored result and initializes Feature Canvas atomically. Compatibility remains deterministic domain evaluation. The prototype handoff builder remains for isolated mock-service fixtures.

P04 project CRUD/ownership/lifecycle contracts are unchanged; P05 extended the same `projects` row (migration `drizzle/0003_light_cerise.sql`); P06 adds AI operation tracking tables (`drizzle/0004_last_santa_claus.sql`, `0005_ai_worker_inputs.sql`) and preserves existing rows/data.

## Migration Entry Changes (P06)

- Added `execution_operations`, `execution_operation_attempts`, and `usage_records` (`src/db/schema/ai.ts`); `executable_input` was added in follow-up migration 0005.
- Added server-only 9Router execution gateway, structured/streaming boundaries, runtime adapters/server functions, operation status/cancellation transport, and standalone pg-boss worker (`worker/index.ts`, `pnpm worker`, queue `ai-operation-execute`).
- M05 is complete for P06 responsibilities. M06 is complete for recommendations/category retry but still owns prototype Feature Generation until P07; PRD/AC/Design/Build/assistant mocks remain deferred to P08–P10.

## Migration Entry Changes (P09)

- M09 is migrated: production Design Generation now runs `design.generate-screens` through the existing 9Router gateway, pg-boss queue and worker as a bounded multi-call pipeline (manifest + per-screen HTML), with canonical PostgreSQL acceptance. The prototype Design generator is retained only for isolated fixtures/tests.
- M03 gains canonical Design responsibilities: `design_directions`, `design_artifacts` (content and layout with independent revisions) and `design_versions`. Deferred Design Assistant proposal metadata remains in the browser overlay.
- M13 is not migrated. Existing Design Assistant proposal application now uses the canonical Design mutation boundary (`applyDesignProposalRow`), but no real Assistant generation, element-editing AI operation or conversation migration was implemented.
- HTML/CSS safety validation is enforced for generated, edited, proposed and restored Design content.

## Migration Entry Changes (P10)

- M10 is migrated: production Build generation now runs `build.generate-plan` through the existing 9Router gateway, pg-boss queue and worker with one bounded structured call and repair, server-constructed canonical identities and full reference/dependency validation. The prototype generator is retained only for isolated fixtures/tests.
- M03 gains canonical Build responsibilities: `task_artifacts` (plan content, implementation progress and layout with independent write revisions) and `task_versions` (immutable plan history). Deferred Build Assistant conversations/proposals and prototype CLI state remain in the browser overlay under the strict deferred-only projection.
- M14 is not migrated: real Task/Workspace Assistant generation remains deferred even though existing proposals can be applied canonically.
- M22 is not migrated: no approved real CLI transport exists; simulated CLI events remain isolated deferred metadata and cannot mutate canonical progress with trusted external provenance.

## Migration Entry Changes (P11)

- P11 does not migrate a new M-entry. It hardens the durable execution infrastructure that P06–P10 migrated artifacts depend on: execution ownership/fencing, lease heartbeat, dispatch reconciliation, orphan recovery, interruption policy and worker lifecycle.
- M11–M14 real Workspace Assistant responsibilities remain deferred, and M22 real CLI integration remains deferred. P11 does not claim that the prototype layer has been removed.
- `execution_operations` gains P11 reliability metadata (migration `0011`); no artifact, billing or admin table is added.

## Migration Entry Changes (P03)

### P03 Migrated: M01 Auth, M02 Session, M04 Account, M20 Onboarding

These four entries are now backed by the server:

- **M01 Auth** → Better Auth instance in `src/server/auth/index.ts`, mounted at `/api/auth/*`; client in `src/lib/auth-client.ts`; Google and GitHub providers.
- **M02 Session** → Better Auth session cookies; the client store is a projection of the server snapshot (`getAuthSnapshot`), not an authority.
- **M04 Account** → `accounts` table in PostgreSQL via `src/server/account-lifecycle.ts` and `src/server/auth/account.ts`; profile updates use revision checks.
- **M20 Onboarding** → `onboarding_preferences` table (committed preferences) plus `accounts.onboarding_status`, persisted atomically by `persistOnboardingCompletion` in `src/server/auth/account.ts`.

Mock fixture modules remain for tests and prototype data, not as runtime authority. Details: `docs/backend/authentication.md`.

## Migration Entry Changes (P01)

### M22 Reclassified: Required → CONDITIONAL

CLI integration (M22) is classified as CONDITIONAL. The `/$projectId/implement` route redirects to tasks, and CLI agent integration is not a confirmed active product capability. Migration will only proceed if explicitly confirmed.

### Sitemap Removed

No migration entry for Sitemap. The feature is explicitly excluded from product scope. Residual schema references remain for legacy compatibility only.

### No New Entries

No new migration entries were added. The 22 existing entries remain valid with the above reclassification.

### P03 Status

M01, M02, M04 and M20 are migrated (see "Migration Entry Changes (P03)"). Remaining entries are unchanged and owned by their target phases, except M03 which is partially migrated at operation level in P04 (see "Migration Entry Changes (P04)").

---

## Migration Entry Changes (P13)

- M17 is migrated: every administrative page and hook now defaults to the
  canonical `adminService` (`src/services/admin-client.ts`) backed by
  authenticated server functions and PostgreSQL read models. Supported
  mutations are account restrictions, payment reconciliation, activation retry,
  safe queued-operation dispatch reconciliation and usage review; commercial
  subscription/catalog mutations remain explicitly unavailable.
- M18 is migrated: administrative authority lives in PostgreSQL
  (`account_restrictions`, `admin_audit_events`, plus canonical accounts,
  subscriptions, payment, usage and execution tables). `specenter.mock-admin.v1`
  is preserved untouched and never imported as authority.
- `createMockAdminService` and the localStorage admin store remain only for
  isolated unit/component tests and prototype fixtures. No production component
  defaults to them and there is no runtime fallback.
- Migration: `drizzle/0013_strong_killraven.sql`. Details:
  [administration.md](administration.md).

## Categories of Existing Code

### Test Fixtures (must remain available)

- `src/services/mock/project-fixtures.ts` — Seed projects for tests
- `src/features/billing/domain/billing-fixtures.ts` — Billing test seeds
- `src/features/admin/fixtures/` — Admin test data
- `tests/e2e/fixtures/` — E2E test fixtures

### Prototype-Only Mocks (remain in prototype branch)

- Mock auth with fixture users
- Mock simulated delays and outcomes

### Legitimate Static Configuration

- `src/features/discovery/content/` — Discovery question catalog
- `src/features/tech-stack/content/` — Technology definitions and catalog
- `src/features/pricing/` — Pricing definitions
- `src/styles/tokens.css` — Design tokens

### Browser-Local UI Preferences (no DB needed)

- Theme preference (localStorage, `src/lib/theme/theme.ts`)
- Export preference
- Pending idea storage
- Mock CLI connection state

### Pure Domain Logic (reusable, not mock)

- `src/features/discovery/domain/` — Discovery validation, reconciliation
- `src/features/tech-stack/domain/` — Stack compatibility, capability resolution
- `src/features/prd/domain/` — PRD document building, diff, export
- `src/features/ac/domain/` — AC validation, task seeding
- `src/features/design/domain/` — Design generation, screen building
- `src/features/tasks/domain/` — Task decomposition, validation
- `src/features/billing/domain/` — Billing policy, usage policy, checkout
- `src/features/projects/domain/` — Artifact availability, project lifecycle

## Migration Entry Changes (P14)

### M21 Contact

- Production path: the contact form calls the server function in
  `src/services/contact-functions.ts`; `src/services/contact-client.ts` is the
  runtime adapter. The old mock is a test-only fixture.
- Server boundary (`src/server/contact/`): strict bounded Zod validation,
  header-injection-safe normalization, a fixed-window rate limiter, duplicate
  idempotency, and a provider-neutral delivery adapter.
- Delivery is an operator-configured, server-owned HTTPS webhook. Without it,
  submission returns `unavailable`; the UI never shows a fake success.
- No contact database inbox was created: the product contract does not require
  one and no retention policy is approved (UD04).
- External email delivery is not verified; no real recipient exists.

### Deferred responsibilities at P14 (superseded by P15)

- At P14, M11–M14 Assistant generation and M22 CLI progress integration were
  deferred; deterministic local assistant behavior was labeled as a local
  preview and was not presented as provider-generated AI. P15 migrates
  M11–M14 and retires M22 from production.
- At P14, the M03 browser overlay still held deferred assistant metadata.
  P15 moves assistant conversations and proposals into canonical
  `projects.assistant_state`.

## Migration Entry Changes (P15)

### M11–M14 Workspace Assistants

- Migrated: the production PRD, AC, Design and Build composers default to the
  server-backed `server*AssistantService` adapters in
  `src/services/assistant-client.ts`. Each request executes the authenticated
  `workspace.assist` operation through the existing 9Router structured execution
  boundary, with bounded context, ownership checks, source revisions,
  cancellation, provider usage/attempt records and canonical conversation
  persistence.
- Structured proposals are validated server-side before they reach the client.
  Applying a proposal still uses the canonical revision-checked artifact
  mutation; a proposal is never an applied change.
- M03 gains `projects.assistant_state` and `projects.assistant_write_revision`.
  Conversations and proposals persist canonically per account/project; the
  browser overlay is no longer assistant authority.
- The deterministic assistant mocks remain test-only fixtures. No production
  component defaults to them.

### Scope Proposals

- The Workspace Assistant can return a validated `scope` proposal from any
  workspace target. `applyScopeProposal` verifies ownership, assistant and
  source revisions, preserves unchanged node identities, validates the resulting
  hierarchy, and marks downstream artifacts stale through their existing source
  revisions. Duplicate application is idempotent.

### AI Wireframe Structure (removed in S02)

- The interactive operation `wireframe.generate-structure` was removed from the
  product along with the Wireframe artifact; the Features Map is the sole Scope
  artifact and the sole visual source for downstream Design. There is no
  Wireframe operation, schema, column or UI today.
- Historical accounting is preserved: `execution_operations` rows of that type
  remain as immutable evidence (they are never deleted or rewritten). Migration
  `drizzle/0017_remove_wireframe_artifacts.sql` finalized any non-terminal row as
  `failed`/`unavailable` and dropped `projects.wireframe_state` and
  `projects.wireframe_decision`.

### Prototype Retirement

- `src/features/tasks/store/task-workspace-store.ts` no longer imports the mock
  Task Assistant or CLI progress service; its prototype assistant/CLI methods
  were removed. The Task page uses the canonical Workspace Assistant.
- The account-subscription compatibility projection moved to
  `tests/helpers/account-subscription.ts`; it is test-only.
- `src/services/mock/projects.ts` remains a test fixture and implements the
  canonical assistant/scope mutation contracts only for isolated tests.
- Migration: `drizzle/0014_sturdy_karnak.sql` (assistant state, assistant write
  revision and its check constraint).

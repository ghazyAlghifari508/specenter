# Specenter — Mock-to-Real Migration Matrix (P01 Updated)

Every confirmed production-relevant runtime mock requiring replacement, with assigned target phase.

---

## Runtime Mocks Requiring Replacement

| ID  | Domain                | Source                                                                       | Consumers                                                                     | Current Behavior                                                             | Current Storage                                                | Existing Contract                                                                         | Replacement                                                            | Dependencies                              | Target Phase                 | Acceptance Criteria                                    | Evidence                                                                               |
| --- | --------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------- | ---------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| M01 | Auth                  | `src/services/mock/auth.ts` — `createMockAuthService` (removed in P03)       | Login/Register routes, session store                                          | Returns fixture users for Google/GitHub; simulated delays and error outcomes | Memory (fixture objects)                                       | `AuthService` interface in `src/services/account.ts`                                      | **MIGRATED (P03)** Better Auth with real Google OAuth and GitHub OAuth | PostgreSQL (P02), Better Auth (P03)       | P03                          | Real OAuth redirects, session creation, token exchange | `src/server/auth/index.ts`, `src/lib/auth-client.ts`, `docs/backend/authentication.md` |
| M02 | Session               | `src/stores/mock-session.ts` — `useMockSessionStore` (removed in P03)        | All authenticated routes, hydration hook                                      | Zustand store with localStorage persistence for mock user session            | localStorage (`specenter.mock-session.v1`)                     | `MockSessionState` type                                                                   | **MIGRATED (P03)** Better Auth real session                            | Auth (M01)                                | P03                          | Real session hydration from Better Auth                | `src/lib/auth-client.ts`, `src/services/auth-client-adapter.ts`                        |
| M03 | Projects              | `src/services/mock/projects.ts` — `createMockProjectService`                 | Dashboard, project routes, all workspace hooks                                | CRUD on in-memory multi-owner library persisted to localStorage              | localStorage (`specenter.mock-projects.v2`)                    | `ProjectService` interface in `src/services/projects.ts`                                  | Real PostgreSQL project persistence via Drizzle                        | PostgreSQL (P02), Auth (P01/P03)          | P04                          | Project CRUD, ownership, lifecycle, query integration  | `src/services/mock/projects.ts`                                                        |
| M04 | Account               | `src/services/mock/account.ts` — `createMockAccountService` (removed in P03) | Settings/Account page, profile hooks                                          | Profile read/update/delete against localStorage session                      | localStorage (session record)                                  | `AccountService` interface in `src/services/account.ts`                                   | **MIGRATED (P03)** Real account persistence linked to auth             | PostgreSQL (P02), Auth (P03)              | P03                          | Profile read/update; account deletion deferred (D29)   | `src/server/account-lifecycle.ts`, `src/services/auth-functions.ts`                    |
| M05 | Discovery             | `src/services/mock/discovery.ts` — `createMockDiscoveryService`              | Discovery flow, idea analysis                                                 | Deterministic fixture-based analysis, adaptive questions, recommendations    | Memory (fixtures in `discovery-fixtures.ts`)                   | `DiscoveryService` interface in `src/services/discovery.ts`                               | Real AI-based idea analysis via 9Router                                | AI Gateway (P06)                          | P05 (persistence) / P06 (AI) | Real idea analysis, adaptive Q&A                       | `src/services/mock/discovery.ts`                                                       |
| M06 | Tech Stack            | `src/services/mock/tech-stack.ts` — `createMockTechStackService`             | Tech Stack selection, feature generation                                      | Deterministic fixture-based recommendations, feature decomposition           | Memory (fixtures in `recommendation-fixtures.ts`)              | `TechStackService` interface in `src/services/tech-stack.ts`                              | Real AI-based stack recommendation                                     | AI Gateway (P06)                          | P05 (persistence) / P06 (AI) | Real tech stack recommendation                         | `src/services/mock/tech-stack.ts`                                                      |
| M07 | PRD Generation        | `src/services/mock/prd-generation.ts` — `createMockPrdGenerationService`     | PRD generation after Feature Canvas                                           | Local adaptive pipeline building PRD from project context                    | Memory (domain logic in `src/features/prd/domain/generation/`) | `PrdGenerationService` interface in `src/services/prd-generation.ts`                      | Real AI-based PRD generation                                           | AI Gateway (P06), Features (P07)          | P08                          | Real PRD generation with AI                            | `src/services/mock/prd-generation.ts`                                                  |
| M08 | AC Generation         | `src/services/mock/acceptance-criteria-generation.ts`                        | AC generation after PRD commit                                                | Deterministic adaptive pipeline from PRD document                            | Memory (domain logic)                                          | `AcceptanceCriteriaGenerationService` in `src/services/acceptance-criteria-generation.ts` | Real AI-based AC generation                                            | AI Gateway (P06), PRD (P08)               | P08                          | Real AC generation with AI                             | `src/services/mock/acceptance-criteria-generation.ts`                                  |
| M09 | Design Generation     | `src/services/mock/design-generation.ts`                                     | Design generation after AC commit                                             | Local pipeline: resolve direction, map screens, assemble artifact            | Memory (domain logic)                                          | `DesignGenerationService` in `src/services/design-generation.ts`                          | Real AI-based design generation                                        | AI Gateway (P06), AC (P08)                | P09                          | Real design generation with AI                         | `src/services/mock/design-generation.ts`                                               |
| M10 | Task Generation       | `src/services/mock/task-generation.ts`                                       | Task/Build generation                                                         | Deterministic adaptive decomposition from AC and feature hierarchy           | Memory (domain logic)                                          | `TaskGenerationService` in `src/services/task-generation.ts`                              | Real AI-based task generation                                          | AI Gateway (P06), Design (P09)            | P10                          | Real task generation with AI                           | `src/services/mock/task-generation.ts`                                                 |
| M11 | PRD Assistant         | `src/services/mock/prd-assistant.ts` — `createMockPrdAssistantService`       | PRD workspace assistant (composer)                                            | Deterministic document transformations based on instruction patterns         | Memory (domain logic)                                          | `PrdAssistantService` in `src/services/prd-assistant.ts`                                  | Real AI-powered PRD assistant                                          | AI Gateway (P06), PRD (P08)               | P08                          | Real AI responses for PRD edits                        | `src/services/mock/prd-assistant.ts`                                                   |
| M12 | AC Assistant          | `src/services/mock/ac-assistant.ts`                                          | AC workspace assistant                                                        | Deterministic AC transformations                                             | Memory                                                         | `AcAssistantService` in `src/services/ac-assistant.ts`                                    | Real AI-powered AC assistant                                           | AI Gateway (P06), AC (P08)                | P08                          | Real AI responses for AC edits                         | `src/services/mock/ac-assistant.ts`                                                    |
| M13 | Design Assistant      | `src/services/mock/design-assistant.ts`                                      | Design workspace assistant                                                    | Deterministic design transformations                                         | Memory                                                         | `DesignAssistantService` in `src/services/design-assistant.ts`                            | Real AI-powered design assistant                                       | AI Gateway (P06), Design (P09)            | P09                          | Real AI responses for design edits                     | `src/services/mock/design-assistant.ts`                                                |
| M14 | Task Assistant        | `src/services/mock/task-assistant.ts`                                        | Task workspace assistant                                                      | Deterministic task transformations                                           | Memory                                                         | `TaskAssistantService` in `src/services/task-assistant.ts`                                | Real AI-powered task assistant                                         | AI Gateway (P06), Tasks (P10)             | P10                          | Real AI responses for task edits                       | `src/services/mock/task-assistant.ts`                                                  |
| M15 | Billing               | `src/services/mock/billing.ts` — `createMockBillingService`                  | Billing pages, usage dialogs, checkout                                        | localStorage-backed billing records with simulated payment lifecycle         | localStorage (`specenter.mock-account-subscriptions.v1`)       | `BillingService` interface in `src/services/billing.ts`                                   | Real Midtrans payment + PostgreSQL billing                             | PostgreSQL (P02), Auth (P03)              | P12                          | Real payment processing, subscription lifecycle        | `src/services/mock/billing.ts`                                                         |
| M16 | Billing Store         | `src/services/mock/billing-store.ts`                                         | Mock billing service                                                          | Read/write billing records to localStorage                                   | localStorage (`specenter.mock-account-subscriptions.v1`)       | —                                                                                         | PostgreSQL billing tables                                              | PostgreSQL (P02)                          | P12                          | —                                                      | `src/services/mock/billing-store.ts`                                                   |
| M17 | Admin                 | `src/services/mock/admin.ts` — `createMockAdminService`                      | Admin routes (overview, users, subs, transactions, plans, ops, health, audit) | localStorage-backed admin data with simulated statistics and operations      | localStorage (`specenter.mock-admin.v1`)                       | `AdminService` interface in `src/services/admin.ts`                                       | Real PostgreSQL queries with admin authorization                       | Auth (P03), Projects (P04), Billing (P12) | P13                          | Real admin operations, real data                       | `src/services/mock/admin.ts`                                                           |
| M18 | Admin Store           | `src/services/mock/admin-store.ts`                                           | Mock admin service                                                            | Read/write admin data to localStorage                                        | localStorage (`specenter.mock-admin.v1`)                       | —                                                                                         | PostgreSQL admin tables                                                | PostgreSQL (P02)                          | P13                          | —                                                      | `src/services/mock/admin-store.ts`                                                     |
| M19 | Mock Payment Provider | `src/services/mock/mock-payment-provider.ts`                                 | Mock billing service                                                          | Simulated payment gateway with configurable outcomes                         | Memory                                                         | —                                                                                         | Midtrans real payment gateway                                          | Midtrans config                           | P12                          | —                                                      | `src/services/mock/mock-payment-provider.ts`                                           |
| M20 | Onboarding            | `src/services/mock/onboarding.ts` (removed in P03)                           | Onboarding flow                                                               | Mock onboarding preferences                                                  | localStorage (session)                                         | —                                                                                         | **MIGRATED (P03)** Real onboarding persistence                         | Auth (P03)                                | P03                          | Onboarding state persisted                             | `src/server/auth/account.ts`, `onboarding_preferences` table                           |
| M21 | Contact               | `src/services/mock/contact.ts`                                               | Contact form                                                                  | Mock contact form submission                                                 | Memory                                                         | —                                                                                         | Real contact/email service                                             | Infrastructure                            | P14                          | Contact form sends email                               | `src/services/mock/contact.ts`                                                         |
| M22 | CLI Progress          | `src/services/mock/cli-progress.ts`                                          | Task CLI integration                                                          | Simulated CLI progress events                                                | Memory                                                         | —                                                                                         | Real CLI agent integration                                             | Tasks (P10)                               | P10 (CONDITIONAL)            | Real CLI communication                                 | `src/services/mock/cli-progress.ts`                                                    |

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

M01, M02, M04 and M20 are migrated (see "Migration Entry Changes (P03)"). Remaining entries are unchanged and owned by their target phases.

---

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

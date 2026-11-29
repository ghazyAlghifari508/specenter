# F01 — Full-Stack Project Initialization, Dependency Verification & Architecture Foundation

## 1. Project context

You are working on Specenter, a Greenfield-only AI-assisted software planning and specification SaaS.

Specenter transforms software ideas into structured, implementation-ready specifications through the following workflow:

1. Idea submission.
2. AI-assisted discovery.
3. Technology stack selection.
4. Interactive Feature Canvas.
5. Product Requirements Document (PRD).
6. Acceptance Criteria (AC).
7. Task dependency planning.
8. Project-level Implement with AI handoff.
9. Implementation progress tracking.
10. Project specification export.

Specenter is not an AI website builder, a source code generator, a repository analysis platform, or an AI coding agent.

The product includes three application surfaces:

- Public-facing website.
- Authenticated user application.
- Admin application.

The existing product designs have already been created in three FigCraft files:

- `public.figcraft`
- `user.figcraft`
- `admin.figcraft`

An independent technology stack research and architecture evaluation has also been completed, including local benchmarks, package compatibility checks, framework comparisons, canvas performance tests, document editor evaluations, and deployment considerations.

The technology choices in this prompt are based on that research.

Do not restart the technology selection process or replace the established architecture based on personal preferences, familiarity, or current framework popularity.

## 2. Primary objective

Initialize the complete Specenter project using its established full-stack technology architecture.

This task must establish a clean, maintainable, verified foundation for the next implementation tasks.

Although the full-stack technology foundation must be prepared now, the current implementation phase is strictly limited to a functional frontend prototype.

The backend, database, authentication, AI generation, billing, durable job processing, and production deployment will be implemented in a later phase.

The result of this task must be a working project foundation, not a collection of architectural proposals.

Perform the actual initialization, dependency installation, configuration, source organization, compatibility verification, and relevant automated checks.

Do not merely provide instructions for the user to perform manually.

## 3. Non-negotiable technology decisions

Use the following established technology stack.

The versions listed below are historical research and benchmark baselines from November 27, 2026.

They are NOT mandatory installation versions.

Actual installation versions must be determined through the verification process defined in Section 5.

### 3.1. Core application stack

| Technology | Research baseline |
|---|---|
| TypeScript | 6.0.3 |
| React | 19.3.1 |
| React DOM | Compatible React version |
| TanStack Start | 1.169.7 |
| TanStack Router | 1.170.46 |
| Vite | 8.4.0 |
| Rolldown | 1.3.4 |
| Nitro | 3.0.261103-rc |
| Node.js | Node.js LTS, Node 24 baseline |
| pnpm | 11.17.0 |

TanStack Start is the primary application framework.

Do not replace it with standalone React + Vite, Next.js, SvelteKit, or another framework.

Vite, Rolldown, and Nitro must follow the officially supported TanStack Start integration model.

Do not independently force versions of transitive build or server-engine dependencies when the framework already manages their compatible versions.

### 3.2. Styling and UI foundation

| Technology | Research baseline |
|---|---|
| Tailwind CSS | 4.3.5 |
| Base UI (`@base-ui/react`) | 1.9.0 |
| Geist | 1.9.2 |
| Geist Mono | Matching Geist font distribution |
| Lucide React | 1.82.0 |

Use Tailwind CSS with its officially supported integration for the selected Vite and TanStack Start versions.

Base UI must serve as the headless interaction primitive foundation.

Specenter's visual components will be designed from the FigCraft source files, not from an opinionated third-party UI theme.

Use Lucide as the research baseline icon library. Do not silently replace it with Hugeicons, Radix Icons, or another icon system.

If the repository contains a newer explicit owner-approved icon-library decision, identify and document that decision before changing the baseline.

Use native CSS transitions where appropriate.

Do not introduce Framer Motion, GSAP, or another animation library without an established requirement.

### 3.3. State management and validation

| Technology | Research baseline |
|---|---|
| TanStack Query | 5.108.4 |
| Zustand | 5.1.0 |
| Zod | 4.6.7 |

Responsibilities:

- TanStack Query: asynchronous data access, query caching, mutation handling, and future server-state integration.
- Zustand: shared client-side state, particularly workspace state, canvas interaction state, and undo/redo where appropriate.
- Zod: runtime validation, input schemas, domain boundaries, and future structured AI output.

Do not treat Zustand as a replacement for all React state.

Do not store every form field, dialog state, and component interaction in global stores.

### 3.4. Interactive canvas

| Technology | Research baseline |
|---|---|
| `@xyflow/react` | 13.0.3 |
| `elkjs` | 0.12.2 |
| `@dagrejs/dagre` | 3.1.4 |
| Web Worker | Native browser API |

Use the following responsibility boundaries:

- React Flow: interactive Feature Canvas and Task Canvas.
- ELK.js: hierarchical Feature Canvas layout and parent-child grouping.
- Dagre: Task Canvas dependency graph layout.
- Custom cycle detection and topological validation: future Task DAG integrity.
- Web Worker: off-main-thread execution of expensive graph layout operations.

Do not implement the canvas features during F01.

Install and verify the required foundations without importing canvas dependencies into public-facing routes.

### 3.5. Document editor

| Technology | Research baseline |
|---|---|
| `@tiptap/react` | 3.35.1 |
| `@tiptap/markdown` | 3.35.1 |
| `@tiptap/extension-table` | 3.35.1 |

Use the open-source, MIT-compatible Tiptap ecosystem.

Install any officially required Tiptap core packages, starter extensions, or peer dependencies according to the verified documentation.

Keep related Tiptap packages on compatible versions.

Do not introduce paid Tiptap Cloud or Tiptap Pro functionality.

Acceptance Criteria will use structured React domain components with schema validation rather than unnecessarily introducing another rich-text editor.

Do not implement the PRD editor, Acceptance Criteria workspace, or document editing features during F01.

### 3.6. Database and persistence foundation

| Technology | Research baseline |
|---|---|
| PostgreSQL | 18, with newer supported releases subject to compatibility verification |
| Drizzle ORM | 0.45.4 |
| node-postgres (`pg`) | 8.23.1 |
| Drizzle Kit | Compatible official version |

PostgreSQL is the selected relational database.

Drizzle ORM is the selected database access and schema management layer.

Use node-postgres as the database driver.

Prepare dependency and configuration foundations only.

Do not create speculative business schemas or connect the application to a database during this task.

### 3.7. Background job processing

| Technology | Research baseline |
|---|---|
| pg-boss | 12.40.0 |
| Node.js LTS | Shared runtime policy |

The future durable worker must run as a dedicated Node.js process within the same repository and share the PostgreSQL infrastructure and relevant domain modules.

It must not become a separate microservice or repository.

Prepare its architectural boundary and dependencies.

Do not implement or start a durable worker during F01.

Do not create a worker that connects to PostgreSQL automatically when the frontend development server starts.

### 3.8. Authentication

| Technology | Research baseline |
|---|---|
| Better Auth | 1.7.28 |
| Drizzle adapter | Official compatible integration |

The future authentication system will use Better Auth with database-backed sessions and the approved OAuth providers.

Verify the current official TanStack Start integration.

Pay particular attention to renamed integration exports and outdated import paths.

Do not assume that integration examples from earlier Better Auth versions are still valid.

Do not implement real authentication, OAuth callbacks, session persistence, or authentication database tables during F01.

### 3.9. AI integration

| Technology | Research baseline |
|---|---|
| Vercel AI SDK (`ai`) | 7.0.183 |
| OpenAI-compatible provider adapter | Official compatible version |
| 9Router | OpenAI-compatible AI gateway |
| SSE / ReadableStream | Native web platform APIs |

The future AI architecture consists of:

- Direct SSE streaming for interactive AI conversations.
- Durable pg-boss jobs for long-running artifact generation.
- Structured AI output validation using Zod.
- OpenAI-compatible provider integration through 9Router.

Prepare required package dependencies and configuration boundaries.

Do not create actual AI endpoints, invoke models, implement streaming services, or consume AI provider credits during F01.

The Vercel AI SDK does not imply deployment to Vercel.

Specenter remains a self-hosted VPS application.

### 3.10. Payment integration

Use Midtrans as the established payment gateway.

The future payment implementation must support the approved hybrid subscription model:

- Free, Pro, and Max subscriptions.
- Monthly AI usage allowances.
- Optional one-time extra usage purchases for eligible paid subscribers.
- Separate monthly and extra usage balances.
- No automatic top-up.
- No pay-as-you-go.

Prepare the required configuration boundary.

Verify whether the current official Midtrans Node.js SDK or a direct server-side API integration is the appropriate supported approach.

Do not install unofficial packages with unclear maintenance or security status.

If an official SDK is appropriate, initialize its dependency without enabling payment processing.

Do not implement checkout APIs, webhooks, payment verification, subscription accounting, or financial ledgers.

### 3.11. Code quality and testing

| Technology | Research baseline |
|---|---|
| Oxlint | 1.95.0 |
| Oxfmt | 0.80.0 |
| Vitest | 5.1.2 |
| Playwright | 1.65.1 |

Use these technologies as the primary code quality and testing toolchain.

Do not introduce ESLint, Prettier, Biome, Jest, or another overlapping toolchain unless an unavoidable compatibility issue is discovered and explicitly documented.

### 3.12. Deployment and monitoring

The established production architecture includes:

- Linux VPS.
- Docker Compose.
- Caddy.
- GitHub Actions.
- Cloudflare DNS/CDN.
- Pino.
- Sentry.
- Uptime Kuma.
- R2/B2-compatible database backup storage.

The Pino research baseline is 10.4.0.

Prepare repository-level infrastructure foundations where appropriate.

External infrastructure services are not npm dependencies.

Do not attempt to provision a VPS, register a domain, configure a live Cloudflare account, deploy a public application, or enable external monitoring during F01.

## 4. Initial repository inspection

Before modifying files, inspect the actual working repository.

Determine:

- Current directory and repository root.
- Existing Git status.
- Existing project files.
- Existing package manifests.
- Existing lockfiles.
- Existing configuration files.
- Existing design source files.
- Existing research reports.
- Available Node.js and pnpm versions.
- Availability of Context7 MCP.
- Any owner-approved architectural instructions already stored in the repository.

Do not assume the repository is empty.

Do not initialize another nested project if a valid project root already exists.

If an application has already been partially initialized, reconcile and improve the existing foundation instead of blindly recreating it.

Preserve all existing owner-created files and unrelated work.

Do not perform destructive Git operations, delete existing designs, overwrite uncommitted changes, or reset repository history.

Do not use a temporary benchmark directory as the actual Specenter project root.

Report genuine conflicts between this task and the existing repository configuration.

## 5. Mandatory Context7 and dependency verification

This is a required implementation phase, not an optional recommendation.

Perform this phase before finalizing dependency installation and configuration.

### 5.1. Verify Context7 connectivity

Start by making a real Context7 MCP request.

Confirm that library resolution and documentation retrieval work.

Do not assume Context7 is working simply because it is listed among available MCP servers.

If available, use its actual library resolution and documentation query tools.

Do not expose API keys or include credentials in documentation, logs, configuration examples, or completion reports.

If Context7 is unavailable or returns an authentication error:

- Report the exact nature of the blocker without exposing secrets.
- Do not fabricate Context7 results.
- Use official documentation, npm registry metadata, official repositories, and official release notes as fallback sources.
- Mark the Context7 verification requirement as incomplete rather than falsely claiming it passed.

Do not allow a documentation-provider failure to silently become a reason to use unsupported APIs.

### 5.2. Verify actual latest versions

For every relevant direct dependency, determine:

- Research baseline version.
- Latest published version.
- Latest stable version.
- Available release tags.
- Supported Node.js versions.
- Relevant peer dependencies.
- Breaking changes since the research baseline.
- Deprecation status.
- Compatibility with the other selected packages.

Use the official npm registry for npm package version verification.

Use official release channels for Node.js, PostgreSQL, Docker, Caddy, and other non-npm technologies.

Context7 is used for documentation and API verification.

Do not treat Context7 as the sole authoritative source for package release metadata.

Useful registry inspection commands include:

```bash
pnpm view <package> version
pnpm view <package> dist-tags --json
pnpm view <package> peerDependencies --json
pnpm view <package> engines --json
```

Adapt the actual commands to the verified local tooling.

Do not copy the historical versions in this prompt directly into package.json without performing verification.

### 5.3. Version selection policy

Select the latest compatible stable version of each established technology.

Apply the following priority:

1. Compatibility with the selected architecture.
2. Official framework and package support.
3. Runtime and build stability.
4. Security and maintenance status.
5. Latest stable release availability.
6. Previously measured benchmark results.

Do not blindly select every package's `latest` tag without examining the dependency graph.

Do not automatically downgrade to historical benchmark versions if newer compatible stable releases exist.

A newer release of the same technology is permitted.

Replacing an established technology with another technology is not permitted without owner approval.

Examples:

- Updating TanStack Start to a newer compatible stable release is allowed.
- Replacing TanStack Start with Next.js is not allowed.
- Updating React Flow is allowed.
- Replacing React Flow with tldraw is not allowed.
- Updating pnpm is allowed.
- Replacing pnpm with Bun is not allowed.

### 5.4. Runtime policy

Use Node.js LTS and pnpm.

Node.js 24 LTS is the previous benchmark baseline.

Verify current LTS status, package compatibility, and available patch releases.

Prefer a supported, current LTS release with demonstrated compatibility.

If selecting a different Node.js LTS major than the benchmark baseline, document the compatibility evidence and the reason.

Do not use Node.js Current, nightly builds, or an experimental runtime merely because its version number is higher.

Do not replace the owner's Windows development environment or globally uninstall their existing runtimes.

If a required runtime is missing, report the prerequisite and use non-destructive version-management approaches where possible.

### 5.5. Prerelease policy

Do not use alpha, beta, canary, or release-candidate versions by default.

However, the previous research identified Nitro as an important exception because the supported TanStack Start integration may require a prerelease server engine.

Verify the current official integration.

If a required framework-managed dependency still uses a prerelease version:

- Confirm that it is officially supported by the selected framework version.
- Determine whether a stable supported alternative now exists.
- Use the supported integration rather than forcing an incompatible stable version.
- Document the prerelease dependency and associated risk.
- Validate build and startup compatibility.

Do not independently override Nitro or Rolldown versions merely to remove a prerelease label.

### 5.6. Dependency conflict handling

Do not use the following as shortcuts to suppress genuine incompatibility:

- `--force`
- Disabling strict peer dependency validation to hide conflicts.
- Arbitrary package overrides.
- Unverified patch packages.
- Editing files directly inside node_modules.
- Ignoring build scripts required by legitimate tooling.
- Disabling TypeScript checks.

A documented, upstream-supported override may be considered only when genuinely necessary and supported by concrete compatibility evidence.

Do not conceal unresolved peer dependency conflicts.

If an approved technology cannot be installed compatibly, preserve the architecture and report the blocker instead of silently replacing the technology.

### 5.7. Required dependency verification record

Create a repository document such as:

`docs/architecture/dependency-baseline.md`

Record the actual selected versions.

Use a table containing:

| Package / Technology | Research Baseline | Latest Stable | Selected Version | Verification Source | Selection Reason |
|---|---|---|---|---|---|

Record:

- Verification date.
- Official documentation links.
- Registry evidence where applicable.
- Context7 retrieval status.
- Important compatibility restrictions.
- Any framework-managed transitive dependencies.
- Any deferred package or infrastructure integration.
- Known warnings and unresolved risks.

Do not populate the report with guessed versions, invented URLs, or unsupported compatibility claims.

Use the actual installed dependency tree as the final installed-version reference.

## 6. Architecture foundation

Implement the foundations of the established architecture:

**Integrated Full-Stack Modular Monolith + Dedicated Durable Worker**

The future production topology is:

```text
Internet / Browser
        |
        v
      Caddy
        |
        v
TanStack Start Web Process
React + Node.js LTS + Nitro
        |
        +--> Interactive AI streaming
        |    via Vercel AI SDK / SSE
        |
        v
PostgreSQL
Application data + future usage ledger + job queue
        ^
        |
Dedicated Node.js Worker
pg-boss + shared domain services
        |
        v
Durable artifact generation
via Vercel AI SDK / 9Router
```

The web process and worker must remain part of one repository and one modular application architecture.

Do not create separate frontend and backend repositories.

Do not introduce a separate HTTP backend framework.

Do not introduce:

- Fastify.
- Elysia.
- Express as a second application framework.
- Hono as a separate backend service.
- Redis.
- BullMQ.
- Temporal.
- Vector databases.
- Microservice orchestration.
- Kubernetes.
- Browser automation infrastructure.
- Repository indexing infrastructure.

These technologies are not required by the established architecture.

The TanStack Start application will eventually own web rendering, server functions, and server routes.

The dedicated worker will eventually own durable background processing.

During the current frontend prototype phase, neither domain backend features nor background job processing should be implemented.

## 7. Current-phase execution boundary

The entire application must remain runnable during frontend development without requiring:

- PostgreSQL.
- Docker.
- Caddy.
- A configured VPS.
- Better Auth credentials.
- OAuth credentials.
- A valid AI provider key.
- 9Router connectivity.
- Midtrans credentials.
- Sentry credentials.
- A running background worker.

The normal frontend development command must not connect to any of these systems.

Installing or preparing backend dependencies does not authorize implementation of backend features.

The distinction is:

```text
F01
  Full-stack technology foundation
  Dependency verification
  Application bootstrap
  Architectural boundaries
  Development tooling
  Optional infrastructure configuration

F02–F26
  Functional frontend prototype
  FigCraft-based UI
  Client-side interactions
  Typed mock services
  Simulated application workflows

Future backend phase
  Actual database schemas
  Authentication
  Server functions and routes
  AI integrations
  Durable workers
  Payment processing
  Production deployment
```

Do not create fake production endpoints.

Do not implement mock HTTP servers simply to simulate a backend when client-side mock services can satisfy the prototype requirements.

TanStack Start's intrinsic framework server is allowed and necessary. Application-specific backend services remain out of scope.

## 8. Initialize the application

Initialize the project using the verified official TanStack Start setup process.

Use pnpm exclusively as the repository package manager.

If an official starter template is used:

- Select the minimal compatible template.
- Remove unnecessary example integrations.
- Remove starter branding and promotional content.
- Remove example counters, example dashboards, and unrelated demo routes.
- Preserve required framework infrastructure.
- Do not remove generated routing infrastructure needed by TanStack Router.

Do not add another starter template on top of a working application.

Establish:

- package.json.
- pnpm lockfile.
- TypeScript configuration.
- Vite configuration.
- Official TanStack Start framework configuration.
- Official router configuration.
- Root application entry and required providers.
- Tailwind CSS integration.
- Basic application route.

Use the currently documented framework conventions.

Do not manually reproduce outdated framework setup instructions from memory.

The initial route may contain only a minimal technical placeholder.

Example:

```text
Specenter
Application foundation initialized.
```

This placeholder is temporary.

Do not design a landing page, pricing page, dashboard, navigation system, or marketing UI during F01.

## 9. Repository and source organization

Organize the project using a modular structure that supports public, user, admin, and future server-side functionality.

Use the following as the intended architectural direction:

```text
specenter/
├── .github/
│   └── workflows/
├── design/
│   └── source/
│       ├── public.figcraft
│       ├── user.figcraft
│       └── admin.figcraft
├── docs/
│   ├── architecture/
│   └── frontend/
├── infrastructure/
├── public/
├── src/
│   ├── routes/
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   └── shared/
│   ├── features/
│   ├── hooks/
│   ├── lib/
│   ├── schemas/
│   ├── services/
│   │   └── mock/
│   ├── stores/
│   ├── styles/
│   ├── server/
│   └── db/
├── worker/
├── tests/
├── .env.example
├── .gitignore
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
└── vite.config.ts
```

This is an architectural direction, not permission to generate dozens of empty directories.

Create directories when they contain meaningful files.

Document future module boundaries instead of generating placeholder files for every future feature.

Follow the actual file-based routing conventions of the selected TanStack Start and TanStack Router versions.

Do not invent a directory hierarchy that conflicts with the framework's route generation behavior.

Use route groups or layout routes when officially supported and appropriate.

Future feature domains include:

- Projects.
- Discovery.
- Tech stack selection.
- Feature Canvas.
- PRD.
- Acceptance Criteria.
- Tasks.
- Implementation tracking.
- Export.
- Account settings.
- Billing.
- Administration.

Do not implement these feature modules during F01.

Avoid premature abstraction.

Do not create generic repository factories, event buses, dependency injection containers, base controller classes, or unnecessary framework wrappers.

## 10. FigCraft source preservation

Locate and verify:

```text
public.figcraft
user.figcraft
admin.figcraft
```

Preserve all three original files.

Treat them as immutable design source files.

Do not modify their internal document structure.

Do not overwrite them with exported assets, generated HTML, or alternative designs.

Inspect their archive structure using a safe, read-only approach.

Record their actual location and basic archive contents.

Where practical, record checksums so later implementation tasks can identify the exact design revision.

If the files are already stored in an appropriate repository location, preserve that location rather than creating unnecessary duplicates.

If files are missing:

- Identify the missing file.
- Record the blocker.
- Do not invent replacement designs.
- Continue project initialization when possible.

Detailed frame inventory, token extraction, component mapping, asset extraction, and visual implementation belong to F02.

Do not perform the complete design conversion during F01.

## 11. Routing foundation

Prepare the officially supported TanStack Router integration.

The architecture must support three future route families:

```text
Public application
├── Landing
├── Pricing
├── Help center
├── Changelog
├── Contact
├── Legal
└── Authentication

Authenticated user application
├── Dashboard
├── Projects
├── Planning workspace
├── Account settings
└── Billing

Admin application
├── Overview
├── Users
├── Subscriptions
├── Transactions
├── Plans
└── Operational tools
```

The names above describe future product areas, not a final URL contract.

Do not invent dozens of routes containing placeholder pages.

Only establish the minimum routing foundation required to verify that TanStack Start works correctly.

The complete route inventory and URL hierarchy should be derived from actual FigCraft frames during the relevant implementation tasks.

Preserve generated router files and their official generation mechanism.

Do not manually edit generated route trees when they are managed by the framework.

## 12. Styling and design system bootstrap

Initialize the selected Tailwind CSS integration.

Prepare Geist and Geist Mono for self-hosted usage through a supported local font-loading approach.

Verify that the application can load both font families without relying on a runtime third-party font CDN.

Prepare the base stylesheet and a minimal semantic styling foundation.

Do not choose new product colors, border radii, shadow systems, spacing scales, component variants, or typography sizes independently.

The definitive design system will be extracted from FigCraft during F02.

Avoid installing or generating an opinionated UI kit.

Base UI primitives should remain unstyled until the appropriate Specenter component styling is implemented.

Do not generate dozens of unused buttons, dropdowns, dialogs, cards, or form components.

Do not apply generic SaaS template aesthetics to the temporary foundation route.

## 13. Application providers and state foundation

Initialize TanStack Query using its officially supported TanStack Start integration.

Ensure that query client lifecycle management is compatible with the application's rendering model.

Do not accidentally share request-specific state between unrelated server requests.

Establish a clear boundary for browser-only state and APIs.

Prepare Zustand and Zod without creating speculative application stores or business schemas.

Use the simplest sufficient architecture.

Future asynchronous frontend operations should use typed mock services.

The intended relationship is:

```text
Route / Feature Component
          |
          v
Feature hook / Query / Mutation
          |
          v
Typed service boundary
          |
          v
Client-side mock implementation
```

During the prototype phase, mock implementations must not depend on actual backend services.

When the real backend is introduced, service implementations can be replaced deliberately without requiring unnecessary rewrites of visual components.

Do not create a universal service abstraction framework.

Do not install an additional global state library, HTTP client, or API framework without a concrete established requirement.

## 14. Server and client module boundaries

Establish explicit boundaries between browser-safe modules and future server-only modules.

The following dependencies must never be imported into the browser bundle:

- PostgreSQL drivers.
- Drizzle database connection modules.
- pg-boss worker modules.
- Server authentication configuration.
- AI provider credentials and server integrations.
- Payment gateway credentials and server integrations.
- Server-side application logging.
- Infrastructure configuration.

Use the official TanStack Start import protection and server/client module conventions supported by the selected version.

Do not rely on naming conventions alone if the framework provides enforceable import boundaries.

Do not reference database or AI integrations from root client providers.

Do not initialize backend services at module import time.

The application must build and start successfully when all backend environment variables are unset.

## 15. Dependency loading and performance boundaries

The previous research identified the landing route bundle size and canvas layout costs as important performance considerations.

Preserve the following requirements:

### Public routes

Public-facing pages must not eagerly import:

- React Flow.
- ELK.js.
- Dagre.
- Tiptap.
- Admin-only modules.
- Workspace-only state.
- Database or server integration dependencies.

Use officially supported route-level code splitting.

Evaluate and document the supported static prerendering strategy for public routes.

Do not introduce SSR or prerendering configuration that breaks the current application foundation.

### Canvas dependencies

ELK.js must eventually be dynamically loaded within a Web Worker when expensive graph layout is required.

Do not import ELK.js into the root application entry.

Do not perform expensive layout computation synchronously during application startup.

Dagre should only be loaded in the relevant task-planning context.

### Editor dependencies

Tiptap should only be loaded by routes or components that require document editing.

Do not include the editor in public or unrelated application bundles.

Installing these packages now does not mean importing them into every page.

Do not create artificial feature implementations merely to demonstrate that every package is installed.

## 16. Environment configuration and secrets

Create a safe `.env.example` that documents the intended configuration categories.

These categories include:

- Application URL.
- Future database connection.
- Future Better Auth configuration.
- Future OAuth credentials.
- Future 9Router endpoint and credentials.
- Future Midtrans configuration.
- Future monitoring configuration.

Use verified integration conventions where applicable.

For deferred features, clearly distinguish proposed application-owned environment variable names from package-mandated variables.

Do not use real credentials.

Do not create a default production secret.

Do not hard-code API keys.

Do not place Context7 credentials in the application environment file.

Context7 credentials belong to the coding agent's MCP configuration, not the Specenter application runtime.

Ensure sensitive local environment files are excluded from version control.

Only expose explicitly public configuration to the browser using the framework's officially supported mechanism.

Do not require all future backend variables to pass validation at frontend startup.

Future backend configuration should be validated when the relevant server module is actually enabled or used.

Do not silently disable environment validation altogether.

## 17. Database, authentication, AI and worker initialization boundaries

Install the approved backend package dependencies and prepare meaningful configuration foundations where they can remain safely dormant.

Do not introduce executable initialization code that automatically opens external connections.

### Database

Prepare Drizzle configuration if it can be defined using the current officially supported conventions without inventing business schemas.

If a valid Drizzle configuration requires a schema that does not yet exist, document the deferred schema requirement instead of creating artificial tables.

Do not run:

```text
Database migrations
Schema pushes
Database seeding
Schema synchronization
Production database introspection
```

### Authentication

Prepare the selected authentication dependency and document the verified integration entry points.

Do not create fake users in a real authentication database.

Do not register OAuth applications or contact external identity providers.

### AI integration

Prepare package dependencies and environment documentation.

Do not make real provider requests.

Do not create API routes that pretend to provide AI generation.

### Durable worker

Reserve and document the dedicated worker boundary.

Do not implement job registration, queue startup, polling loops, worker heartbeats, or database-backed processing.

Do not include a fake worker that exits successfully and is incorrectly described as an operational durable worker.

A future worker entry point may be documented without creating a non-functional process.

### Payment

Prepare the integration boundary and configuration requirements.

Do not create live or sandbox payment transactions.

Do not implement financial behavior before the backend phase.

## 18. Development environment requirements

The owner's local development environment is Windows.

Ensure the repository can be developed using Windows-compatible commands and Node.js tooling.

Production will eventually target a Linux VPS.

Requirements:

- Use cross-platform package scripts.
- Avoid Bash-only scripts for normal development workflows.
- Avoid hard-coded absolute paths.
- Avoid Windows-only filesystem assumptions.
- Avoid Unix-only environment-variable assignment syntax in required package scripts.
- Use consistent path resolution.
- Ensure source filenames work correctly on case-sensitive Linux filesystems.

Do not require WSL, Docker Desktop, or Linux as a prerequisite for running the frontend prototype.

Do not install global system software without authorization.

Use project-local dependencies wherever practical.

## 19. Infrastructure foundation

Prepare the repository for the future VPS deployment strategy.

The eventual topology consists of:

```text
Docker Compose
├── Caddy
├── TanStack Start web process
├── Dedicated Node.js worker
└── PostgreSQL
```

Prepare infrastructure configuration only where it can be accurate for the current project.

For the current phase:

- A web application Dockerfile may be prepared using the verified framework build output.
- A Compose configuration may define the optional development or future infrastructure topology.
- Backend-related services must remain disabled or clearly separated from the normal frontend workflow.
- Caddy configuration may be prepared as a future reverse-proxy template.
- Secrets and domains must remain configurable.
- PostgreSQL must not be unnecessarily exposed to public network interfaces.

For future SSE support, document Caddy streaming and buffering considerations using verified official configuration syntax.

Do not configure a worker container as operational if no worker implementation exists.

Do not make the default frontend development command start Docker Compose.

Do not start Docker containers unless necessary for an explicitly scoped configuration check.

If Docker is unavailable locally, record that limitation.

Do not claim container execution has been verified when only configuration files have been inspected.

Do not introduce Vercel deployment configuration.

## 20. Monitoring foundation

Prepare the selected Pino and Sentry dependency strategy.

Keep production monitoring dormant.

Pino must remain server-side.

Sentry must not transmit events to an external account until explicitly configured and enabled.

Document the future role of:

- Pino for application logging.
- Sentry for error monitoring.
- Uptime Kuma for external availability monitoring.
- R2/B2 for off-site database backups.

Do not install Uptime Kuma as an application dependency.

Do not provision external monitoring or backup infrastructure during this task.

Do not claim that the monitoring stack is operational.

## 21. Code quality tooling

Configure Oxlint and Oxfmt according to their verified official documentation.

Create appropriate linting and formatting scripts.

Enable meaningful TypeScript strictness.

Do not weaken existing compiler settings merely to make an incomplete implementation pass.

Do not introduce blanket suppression patterns such as:

- Unnecessary `any`.
- Global `@ts-ignore`.
- Broad lint rule disabling.
- Disabling module resolution checks.
- Ignoring all generated or application source files.
- Suppressing unresolved imports.

Exclude only legitimate generated files, build artifacts, dependency directories, and external design source data where appropriate.

Do not force code formatting tools to modify the original FigCraft files.

Configure consistent line endings and cross-platform behavior where appropriate.

Use concise source code comments.

Do not add decorative comment banners or verbose AI-generated explanations for self-evident code.

## 22. Testing foundation

Configure Vitest and Playwright.

Use official integrations compatible with the selected framework and dependency versions.

For F01, establish only the testing infrastructure and meaningful foundation-level checks.

Examples:

- A minimal test confirming that the test runner works.
- A test for an actual initialization utility, if one exists.
- Validation of configuration or environment parsing that has been implemented.

Do not create dozens of trivial tests that assert constants or test the testing library itself.

Do not add meaningless tests solely to increase the reported test count.

Do not claim high coverage from testing temporary placeholder code.

Playwright must be prepared for the future frontend QA workflow.

Do not conduct full browser QA, screenshot regression campaigns, or unrelated browser-based UI testing during F01.

Comprehensive browser QA belongs to F26.

## 23. Package scripts

Create clear and consistent package scripts.

Provide the supported equivalents of:

```text
pnpm dev
pnpm build
pnpm start
pnpm typecheck
pnpm lint
pnpm lint:fix
pnpm format
pnpm format:check
pnpm test
pnpm test:watch
pnpm test:e2e
pnpm check
```

The exact command behind each script must follow the verified package documentation.

Do not guess the TanStack Start or Nitro production startup path.

Ensure production startup uses the actual generated build output.

The `check` script should combine appropriate non-destructive quality checks.

Do not make the quality check script automatically rewrite source files.

Do not create commands that misleadingly suggest unavailable backend features are operational.

Do not introduce worker startup, migration, or payment testing scripts until their corresponding implementation actually exists.

## 24. Dependency and package management policy

Use a single pnpm lockfile.

Do not create package-lock.json, yarn.lock, or bun.lock.

If other lockfiles already exist, determine their origin before modifying them.

Set the repository's package manager metadata using the selected verified pnpm version.

Define a supported Node.js runtime policy.

Preserve compatible dependency versions through the committed lockfile.

Use exact dependency pins where justified for framework integration, prerelease dependencies, and tightly coupled package families.

Do not unnecessarily duplicate framework-managed transitive packages as direct dependencies.

Configure appropriate supply-chain protections supported by the selected pnpm version.

Do not silently bypass protections merely because a new package release is too recent.

Do not approve every dependency build script indiscriminately.

Only permit required and trusted build scripts after inspecting their purpose.

Do not run automatic vulnerability fixes that introduce uncontrolled major-version changes.

Document significant dependency warnings and security findings.

## 25. Continuous integration foundation

Prepare a basic GitHub Actions CI workflow suitable for the repository.

The intended CI checks include:

1. Install the selected Node.js version.
2. Configure the selected pnpm version.
3. Install dependencies using the frozen lockfile.
4. Run type checking.
5. Run linting.
6. Run formatting checks.
7. Run relevant tests.
8. Build the application.

Use the official current setup actions and compatible versions.

CI must not require production credentials or a running PostgreSQL instance for the current frontend phase.

Do not configure automatic production deployment.

Do not upload Docker images to a public registry.

Do not configure cloud credentials.

Do not add full Playwright E2E execution until a meaningful test suite exists.

Prepare the workflow file without pushing repository changes or modifying remote repository settings.

## 26. Architecture documentation and handoff

Create concise, factual repository documentation that future coding agents can use without reconstructing the entire project context.

Recommended documentation:

```text
README.md

docs/architecture/
├── architecture.md
├── dependency-baseline.md
└── implementation-boundaries.md

docs/frontend/
└── F01-handoff.md
```

Use an existing documentation structure if appropriate.

Avoid duplicating the same information across multiple documents.

### README

Include:

- Project purpose.
- Required local runtime.
- Package manager.
- Installation command.
- Development command.
- Build and startup commands.
- Available quality commands.
- Current frontend-only implementation boundary.
- Required and optional environment configuration.

### Architecture document

Include:

- Integrated modular monolith architecture.
- Web process and future dedicated worker.
- Server/client module boundaries.
- Main technology responsibilities.
- Production deployment direction.
- Deferred backend integration.

### Dependency baseline

Include the actual dependency verification results defined in Section 5.

### Implementation boundaries

Document:

- What is active now.
- What is prepared but dormant.
- What is explicitly deferred.
- Which modules must remain server-only.
- Which dependencies must be lazy-loaded.
- How future frontend mock services should be organized.

### F01 handoff

Record:

- Completed initialization work.
- Actual repository structure.
- Selected dependency versions.
- Configuration decisions.
- Verified commands.
- Known warnings.
- Missing prerequisites.
- Context7 status.
- Required follow-up work for F02.

Do not write speculative marketing content.

Do not produce lengthy architecture documentation that simply repeats this prompt.

Document actual implementation decisions and evidence.

## 27. Mandatory implementation verification

After initialization, run the applicable real verification commands.

At minimum, verify:

- Installed Node.js version.
- Installed pnpm version.
- Dependency installation.
- Dependency resolution.
- TypeScript type checking.
- Oxlint.
- Oxfmt check.
- Vitest.
- Production build.
- Development server startup.
- Production startup compatibility when supported by the current build.

A lightweight HTTP request to the initialized application may be used to confirm successful startup.

This is a technical bootstrap check, not browser QA.

Verify that the application starts without:

- DATABASE_URL.
- Authentication credentials.
- AI provider credentials.
- Midtrans credentials.
- Docker services.
- A running worker.

Stop only the temporary development or production processes started by this task after verification is complete.

Do not terminate unrelated processes belonging to the user.

Inspect relevant build warnings.

Verify that public/root application code does not import server-only integrations or heavy workspace dependencies.

Do not manufacture successful test output.

Do not report a command as passing unless it was actually executed and returned a successful result.

If a check fails:

1. Identify the underlying cause.
2. Fix it within the approved task scope.
3. Re-run the relevant check.
4. Report any genuinely unresolved blocker.

Do not conceal failures by removing tests, disabling checks, or changing the established technology stack.

## 28. Anti-slop implementation requirements

This task must produce a restrained, maintainable engineering foundation.

Avoid implementation patterns commonly associated with AI-generated codebases:

- Unnecessary boilerplate.
- Empty abstractions.
- Redundant wrapper components.
- Duplicate configuration files.
- Multiple overlapping libraries for the same responsibility.
- Speculative business logic.
- Placeholder APIs.
- Fake operational services.
- Large files containing unrelated responsibilities.
- Excessive global state.
- Unnecessary architectural layers.
- Dependency installation without understanding compatibility.
- Generic architecture copied from unrelated SaaS templates.
- Outdated framework APIs.
- Unverified documentation references.
- Meaningless tests.
- Excessive generated documentation.
- Unnecessary comments.
- Silently suppressed errors.

Prefer:

- Framework-native conventions.
- Explicit module boundaries.
- Small, purposeful configurations.
- Type safety.
- Minimal necessary abstraction.
- Reproducible dependency installation.
- Clear ownership of client and server concerns.
- Evidence-based dependency choices.
- Incremental implementation.

Do not confuse complexity with quality.

Do not add enterprise infrastructure merely to make the project appear production-ready.

The foundation should be expandable without being prematurely overengineered.

## 29. Strict scope restrictions

During F01, do not implement:

- Landing page.
- Pricing page.
- Public navigation.
- Help center.
- Authentication UI.
- Onboarding UI.
- User dashboard.
- Admin dashboard.
- Feature Canvas.
- Task Canvas.
- PRD editor.
- Acceptance Criteria editor.
- Kanban.
- Project management features.
- Billing screens.
- Checkout screens.
- Actual database schemas.
- Database migrations.
- Real authentication.
- AI provider requests.
- AI generation.
- Payment processing.
- Webhook handling.
- Durable background jobs.
- CLI functionality.
- Real production deployment.
- Complete FigCraft design extraction.
- Full browser QA.

Do not redesign any existing FigCraft file.

Do not begin F02 automatically.

Do not change the established technology selection.

Do not implement unrequested features.

Do not perform a Git commit, push, or destructive repository operation without authorization.

## 30. Acceptance criteria

F01 is considered complete only when the following conditions are satisfied.

### Dependency verification

- Context7 connectivity was actually tested.
- Official registry versions were checked.
- Relevant current documentation was reviewed.
- The latest compatible stable versions were selected.
- Framework-managed dependency compatibility was preserved.
- Dependency choices were recorded with evidence.
- A reproducible pnpm lockfile exists.
- There are no concealed dependency conflicts.

### Application foundation

- TanStack Start is correctly initialized.
- React and TypeScript are correctly integrated.
- Node.js LTS and pnpm are consistently used.
- The official routing foundation works.
- The application builds successfully.
- The development server starts successfully.
- The initial route is accessible.
- No unnecessary starter-template content remains.

### Architecture

- The modular monolith direction is established.
- Public, user, and admin application boundaries are documented.
- The future dedicated worker boundary is established.
- Server-only dependencies remain isolated.
- Backend integration foundations are prepared without active business implementations.
- The frontend is not dependent on external backend services.

### Design foundation

- The original FigCraft source files remain unchanged.
- Their actual locations are documented.
- Tailwind CSS is initialized.
- Geist and Geist Mono are prepared.
- The project does not introduce an independent visual design system.
- No actual product page has been redesigned or implemented.

### Quality and infrastructure

- Oxlint and Oxfmt are configured.
- Vitest is configured.
- Playwright infrastructure is prepared.
- Relevant quality checks pass.
- Basic CI is prepared.
- Infrastructure configuration is safe and appropriately dormant.
- No credentials are committed.
- Windows development compatibility is preserved.
- Unresolved blockers are documented accurately.

### Scope integrity

- No actual backend feature has been implemented.
- No real AI request has been made.
- No payment transaction has been created.
- No database migration has been executed.
- No durable worker has been started.
- No unapproved architecture changes have been introduced.

If any acceptance criterion cannot be satisfied, mark the task as partially complete or blocked where appropriate.

Do not claim full completion when essential checks remain unresolved.

## 31. Required completion report

After completing the actual implementation, provide a concise, evidence-based report using the following structure.

### 1. Task status

State one of:

- Completed.
- Partially completed.
- Blocked.

Explain any limitation.

### 2. Selected technology versions

Provide the actual installed versions.

Distinguish between:

- Direct dependencies.
- Framework-managed dependencies.
- External infrastructure technologies.
- Deferred integrations.

### 3. Dependency verification

Report:

- Context7 status.
- Official registry verification.
- Relevant documentation references.
- Changes from the research baseline.
- Reasons for any older selected versions.
- Remaining compatibility risks.

### 4. Architecture and repository structure

Show the actual resulting directory structure.

Do not display an aspirational folder tree that has not been created.

Summarize important architectural decisions.

### 5. Files created and modified

List meaningful files and their purpose.

Do not include node_modules or every generated build artifact.

### 6. Verification results

Provide a table:

| Check | Command Executed | Result | Relevant Notes |
|---|---|---|---|

Only report checks that were actually performed.

Mark unexecuted checks as Not run.

### 7. Backend and infrastructure readiness

Identify:

- Installed dependencies.
- Prepared configurations.
- Dormant integrations.
- Deferred implementations.
- External prerequisites.

Clearly distinguish an initialized foundation from an operational backend.

### 8. Known issues

Report:

- Build warnings.
- Prerelease dependencies.
- Peer dependency limitations.
- Security findings.
- Missing design files.
- Missing infrastructure tooling.
- Context7 limitations.
- Any unresolved errors.

Do not hide inconvenient results.

### 9. How to run the project

Provide the actual verified commands for:

- Dependency installation.
- Development.
- Quality checks.
- Testing.
- Production build.
- Production startup.

### 10. Handoff to F02

Identify what F02 can safely assume has already been completed.

Confirm that the FigCraft design extraction and design system implementation have not been prematurely performed.

Stop after completing F01.

Do not proceed to F02 until the owner explicitly requests it.

The final result must be a verified, minimal, extensible Specenter foundation that preserves the established architecture and is immediately suitable for the upcoming frontend-only implementation phase.
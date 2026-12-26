# Specenter — Logical Data Model

## Overview

This document defines the logical persistence model for Specenter's production backend. It covers entity definitions, data dictionary, ER diagrams, ownership, constraints, indexing rationale, versioning strategy, deletion behavior, and sensitivity classification.

> **Implementation status:** P03 authentication/account entities (`user`, `session`, `account`, `verification`, `accounts`, `onboarding_preferences`), the P04 canonical `projects` entity, P05 Discovery/Tech Stack artifacts stored on `projects`, P06 AI execution/usage tables, P07 Feature Canvas/Initial PRD Handoff columns, P08 canonical Spec/AC documents plus immutable versions (`prd_documents`, `prd_versions`, `ac_documents`, `ac_versions`), P09 canonical Design Direction, artifacts and immutable versions (`design_directions`, `design_artifacts`, `design_versions`), and P10 canonical Build artifacts and immutable versions (`task_artifacts`, `task_versions`) are implemented today (migrations `0000`–`0010`). Discovery drafts, confirmed Discovery, Tech Stack drafts, and Feature Generation handoffs are project-owned JSONB columns on `projects` (not separate tables). Spec, AC, Design and Build workspace _documents and versions_ are separate tables; their conversation/proposal state remains deferred. Every other entity below is a conceptual future entity owned by a later phase. See "Implemented in P03–P10" for the actual schema.

## Entity Inventory

### Better Auth-Managed Tables (P03)

Better Auth with Drizzle adapter manages the following tables. These are referenced but not designed here; their exact schema is defined by Better Auth and the Drizzle adapter.

| Entity         | Purpose                      | Reference from Application |
| -------------- | ---------------------------- | -------------------------- |
| `user`         | Authentication identity      | `account.userId`           |
| `session`      | Active sessions              | Server-side only           |
| `account`      | OAuth provider links         | Server-side only           |
| `verification` | Email verification (if used) | Server-side only           |

### Application-Owned Tables (Required Foundation)

| #   | Entity                          | Domain             | Phase                                            | Evidence                                                                 |
| --- | ------------------------------- | ------------------ | ------------------------------------------------ | ------------------------------------------------------------------------ |
| 1   | `accounts`                      | Auth & Account     | P03                                              | Account profile service, onboarding schema                               |
| 2   | `onboarding_preferences`        | Auth & Account     | P03                                              | Onboarding preferences schema                                            |
| 3   | `projects`                      | Project Management | P04 (IMPLEMENTED; extended P05)                  | ProjectRecord schema, ProjectService, P05 artifact columns               |
| 4   | `project_drafts`                | Project Management | Not a separate table                             | Discovery draft is `projects.discovery_draft` (canonical, P05)           |
| 5   | `discovery_drafts`              | Discovery          | P05 (IMPLEMENTED as project column)              | `projects.discovery_draft` (`DiscoveryDraftSchema`)                      |
| 6   | `discovery_confirmed_contexts`  | Discovery          | P05 (IMPLEMENTED as project column)              | `projects.confirmed_discovery` (`ConfirmedDiscoveryContextSchema`)       |
| 7   | `tech_stack_drafts`             | Tech Stack         | P05 (IMPLEMENTED as project column)              | `projects.tech_stack_draft` (`ProjectTechStackDraftSchema`)              |
| 8   | `feature_generation_handoffs`   | Tech Stack         | P05 (IMPLEMENTED as project column)              | `projects.feature_generation_handoff` (`FeatureGenerationHandoffSchema`) |
| 9   | `projects.feature_canvas_state` | Feature Canvas     | P07                                              | ProjectFeatureCanvasStateSchema                                          |
| 10  | `prd_documents`                 | PRD                | P08                                              | PrdDocumentSchema                                                        |
| 11  | `prd_versions`                  | PRD                | P08                                              | PrdVersionSchema                                                         |
| 12  | `prd_workspace_states`          | PRD                | P08                                              | ProjectPrdWorkspaceStateSchema                                           |
| 13  | `acceptance_criteria_documents` | AC                 | P08                                              | AcGeneratedDocumentSchema                                                |
| 14  | `ac_versions`                   | AC                 | P08                                              | AcVersionSchema                                                          |
| 15  | `ac_workspace_states`           | AC                 | P08                                              | AcWorkspaceStateSchema                                                   |
| 16  | `design_artifacts`              | Design             | P09 (IMPLEMENTED)                                | ProjectDesignArtifactSchema                                              |
| 17  | `design_proposals`              | Design             | Deferred (Assistant)                             | DesignProposalSchema (browser overlay)                                   |
| 18  | `design_history`                | Design             | P09 (IMPLEMENTED as `design_versions`)           | DesignHistoryEntrySchema                                                 |
| 19  | `task_plans`                    | Build              | P10 (IMPLEMENTED as `task_artifacts`)            | TaskGenerationResultSchema                                               |
| 20  | `tasks`                         | Build              | P10 (IMPLEMENTED inside `task_artifacts.tasks`)  | ImplementationTaskSchema                                                 |
| 21  | `task_versions`                 | Build              | P10 (IMPLEMENTED)                                | TaskVersionSchema                                                        |
| 22  | `task_workspace_states`         | Build              | P10 (IMPLEMENTED as artifact + deferred overlay) | TaskWorkspaceStateSchema                                                 |
| 23  | `assistant_conversations`       | Assistant          | P08–P10                                          | ProjectAssistantConversationSchema                                       |
| 24  | `assistant_proposals`           | Assistant          | P08–P10                                          | Proposal schemas (PRD/AC/Design/Tasks)                                   |
| 25  | `execution_operations`          | AI Execution       | P06                                              | AI operation tracking requirements                                       |
| 26  | `subscriptions`                 | Billing            | P12                                              | BillingSubscriptionSchema                                                |
| 27  | `usage_balances`                | Billing            | P06 (foundation) / P12 (full)                    | UsageBalanceSchema                                                       |
| 28  | `usage_records`                 | Billing            | P06 (foundation)                                 | Usage accounting requirements                                            |
| 29  | `transactions`                  | Billing            | P12                                              | BillingTransactionSchema                                                 |
| 30  | `payment_methods`               | Billing            | P12                                              | PaymentMethodSchema                                                      |
| 31  | `invoices`                      | Billing            | P12                                              | DemoInvoiceSchema                                                        |
| 32  | `plan_definitions`              | Billing            | P12                                              | PLAN_CATALOG                                                             |
| 33  | `extra_usage_packages`          | Billing            | P12                                              | EXTRA_USAGE_PACKAGES                                                     |

### JSONB Artifact Responsibilities (Conceptual Model)

Rather than fully normalizing every nested object, cohesive artifacts that are read/written as units are stored as JSONB. **P05 implements Discovery/Tech Stack persistence as project-owned JSONB columns on `projects`** (`src/db/schema/projects.ts`, migration `0003_light_cerise.sql`): `discovery_draft`, `confirmed_discovery`, `tech_stack_draft`, and `feature_generation_handoff`. Every other row below remains conceptual and requires its owning phase to create the actual storage (future phases are not required to use every column listed here):

| Owning Entity | JSONB Column                                       | Schema                                   | Rationale                                                                 |
| ------------- | -------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- |
| `projects`    | `discovery_draft` (IMPLEMENTED P04, canonical P05) | DiscoveryDraftSchema                     | Canonical Discovery draft, validated at runtime                           |
| `projects`    | `confirmed_discovery` (IMPLEMENTED P05)            | ConfirmedDiscoveryContextSchema          | Confirmed context, server-constructed                                     |
| `projects`    | `tech_stack_draft` (IMPLEMENTED P05)               | ProjectTechStackDraftSchema              | Editable draft with selections/compatibility                              |
| `projects`    | `feature_generation_handoff` (IMPLEMENTED P05)     | FeatureGenerationHandoffSchema           | Validated Feature Generation handoff                                      |
| `projects`    | `acceptance_criteria_generation_result`            | AcceptanceCriteriaGenerationResultSchema | Generated result                                                          |
| `projects`    | `task_generation_result`                           | TaskGenerationResultSchema               | Generated result                                                          |
| `projects`    | `design_direction`                                 | ProjectDesignDirectionSchema             | Optional preference (retired: canonical in `design_directions` since P09) |
| `projects`    | `downstream_artifact_status`                       | DownstreamArtifactStatusSchema           | Derived status flags                                                      |
| `projects`    | `main_preview`                                     | ProjectMainPreviewSchema                 | Derived preview                                                           |
| `projects`    | `acceptance_preview`                               | ProjectAcceptanceCriterionPreviewSchema  | Derived preview                                                           |
| `projects`    | `task_graph_preview`                               | ProjectTaskGraphPreviewSchema            | Derived preview                                                           |
| `projects`    | `project_assistant_state`                          | ProjectAssistantStateSchema              | Assistant conversation state                                              |

### Conditional Entities

| Entity               | Condition                           | Phase |
| -------------------- | ----------------------------------- | ----- |
| `cli_agent_sessions` | If CLI integration is confirmed     | P10   |
| `exported_artifacts` | If export format persistence needed | P10   |
| `audit_logs`         | Admin audit trail                   | P13   |

### Excluded Entities (Removed Capabilities)

| Entity          | Reason                                        |
| --------------- | --------------------------------------------- |
| `sitemaps`      | Sitemap explicitly removed from product scope |
| `sitemap_pages` | Sitemap explicitly removed from product scope |

## ER Diagrams

### Core Domain Relationships

```mermaid
erDiagram
    accounts ||--o{ projects : owns
    accounts ||--o{ subscriptions : has
    accounts ||--o{ execution_operations : initiates
    accounts ||--|| onboarding_preferences : has

    projects ||--o| discovery_drafts : contains
    projects ||--o| discovery_confirmed_contexts : contains
    projects ||--o| tech_stack_drafts : contains
    projects ||--o| feature_generation_handoffs : contains
    projects ||--o| prd_documents : contains
    projects ||--o| prd_workspace_states : contains
    projects ||--o| acceptance_criteria_documents : contains
    projects ||--o| ac_workspace_states : contains
    projects ||--o| design_artifacts : contains
    projects ||--o| task_plans : contains
    projects ||--o| task_workspace_states : contains
    projects ||--o| assistant_conversations : contains

    prd_documents ||--o{ prd_versions : has
    acceptance_criteria_documents ||--o{ ac_versions : has
    design_artifacts ||--o{ design_history : has
    design_artifacts ||--o{ design_proposals : has
    task_plans ||--o{ tasks : contains
    task_plans ||--o{ task_versions : has

    subscriptions ||--o{ usage_balances : tracks
    subscriptions ||--o{ transactions : generates
    subscriptions ||--o{ invoices : has
    execution_operations ||--o{ usage_records : produces
```

### Billing Domain

```mermaid
erDiagram
    accounts ||--o{ subscriptions : has
    subscriptions ||--|| usage_balances : tracks
    subscriptions ||--o{ transactions : generates
    subscriptions ||--o{ payment_methods : stores
    subscriptions ||--o{ invoices : has
    subscriptions }o--|| plan_definitions : references
    transactions ||--o| invoices : results_in
```

### Execution Domain

```mermaid
erDiagram
    accounts ||--o{ execution_operations : owns
    projects o|--o{ execution_operations : optional_scope
    execution_operations ||--o{ execution_operation_attempts : attempts
    execution_operation_attempts ||--o| usage_records : measures
    accounts ||--o{ usage_records : owns
    projects o|--o{ usage_records : optional_scope
```

## Data Dictionary

### Entity: `accounts` (IMPLEMENTED in P03)

| Field             | Type          | Nullable | Default           | Description                                                  |
| ----------------- | ------------- | -------- | ----------------- | ------------------------------------------------------------ |
| id                | `uuid`        | NOT NULL | gen_random_uuid() | Primary key; stable application identity                     |
| user_id           | `text`        | NOT NULL | —                 | FK to Better Auth `user.id`, ON DELETE CASCADE               |
| full_name         | `text`        | NOT NULL | ''                | Display name                                                 |
| avatar            | `jsonb`       | NULLABLE | NULL              | Confirmed avatar contract (bounded local data-URL reference) |
| onboarding_status | `text`        | NOT NULL | 'not-started'     | Onboarding: not-started, in-progress, completed, skipped     |
| is_admin          | `boolean`     | NOT NULL | false             | Server-authoritative admin flag (D14)                        |
| revision          | `integer`     | NOT NULL | 0                 | Optimistic concurrency for profile writes                    |
| created_at        | `timestamptz` | NOT NULL | now()             | Creation timestamp                                           |
| updated_at        | `timestamptz` | NOT NULL | now()             | Last update timestamp                                        |
| deleted_at        | `timestamptz` | NULLABLE | NULL              | Soft delete timestamp                                        |

**Unique constraints:** `user_id` UNIQUE (`ix_accounts_user_id`)
**Indexes:** `ix_accounts_deleted_at` on `deleted_at`
**Ownership:** Self (via user_id)
**Deletion:** Soft delete column exists; the destructive account flow is currently unavailable pending project/billing ownership
**Sensitivity:** Internal (non-PII). The `avatar` column stores a bounded data URL, not an external URL.

### Entity: `onboarding_preferences` (IMPLEMENTED in P03)

| Field       | Type          | Nullable | Default           | Description                                           |
| ----------- | ------------- | -------- | ----------------- | ----------------------------------------------------- |
| id          | `uuid`        | NOT NULL | gen_random_uuid() | Primary key                                           |
| account_id  | `uuid`        | NOT NULL | —                 | FK to accounts.id                                     |
| preferences | `jsonb`       | NOT NULL | '{}'              | OnboardingPreferences (role, experience, tools, etc.) |
| created_at  | `timestamptz` | NOT NULL | now()             |                                                       |
| updated_at  | `timestamptz` | NOT NULL | now()             |                                                       |

**Unique constraints:** `account_id` UNIQUE (`ix_onboarding_preferences_account_id`)
**Foreign key:** `account_id` → `accounts(id)` ON DELETE CASCADE
**Ownership:** Account
**Deletion:** Cascade with account
**Sensitivity:** Internal

### Implemented in P03–P06

Migrations: `drizzle/0000_flimsy_salo.sql`, `drizzle/0001_slippery_landau.sql` (provider_username fix), `drizzle/0002_happy_kylun.sql`, `drizzle/0003_light_cerise.sql` (P05), `drizzle/0004_last_santa_claus.sql` and `drizzle/0005_ai_worker_inputs.sql` (P06, applied).

| Table                          | Owner       | Notes                                                                                                   |
| ------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------- |
| `user`                         | Better Auth | Identity; `provider_username` additional field                                                          |
| `session`                      | Better Auth | Active sessions                                                                                         |
| `account`                      | Better Auth | OAuth provider links (singular; distinct from `accounts`)                                               |
| `verification`                 | Better Auth | Verification records                                                                                    |
| `accounts`                     | Specenter   | Application profile, admin flag, revision                                                               |
| `onboarding_preferences`       | Specenter   | Committed onboarding preferences                                                                        |
| `projects`                     | Specenter   | Canonical project identity, ownership, metadata, lifecycle, and P05 Discovery/Tech Stack artifacts      |
| `execution_operations`         | Specenter   | P06 durable AI operation state, idempotency/source revisions, validated executable input/result, job id |
| `execution_operation_attempts` | Specenter   | P06 per-provider-attempt state, normalized token measurements, usage status, duration                   |
| `usage_records`                | Specenter   | P06 factual per-attempt usage measurements (unique per attempt; no commercial credit/balance policy)    |

Schemas: `src/db/schema/auth.ts`, `src/db/schema/account.ts`, `src/db/schema/projects.ts`, `src/db/schema/ai.ts`, registered in `src/db/schema/index.ts`. AI execution/tracking tables are documented in `docs/backend/ai-execution.md`.

### Entity: `projects` (IMPLEMENTED in P04; extended in P05)

| Field                      | Type          | Nullable | Default  | Description                                                  |
| -------------------------- | ------------- | -------- | -------- | ------------------------------------------------------------ |
| id                         | `text`        | NOT NULL | —        | Primary key; route-safe project id (`proj_*`)                |
| owner_id                   | `uuid`        | NOT NULL | —        | FK to `accounts.id` (application identity, not auth user id) |
| name                       | `text`        | NOT NULL | —        | Non-blank trimmed project name                               |
| description                | `text`        | NOT NULL | ''       | Project description / idea text                              |
| lifecycle                  | `text`        | NOT NULL | 'active' | `active` or `archived`                                       |
| planning_stage             | `text`        | NOT NULL | 'idea'   | `idea`, `discovery`, `tech-stack`, `features`, `workspace`   |
| is_draft                   | `boolean`     | NOT NULL | false    | Draft presentation flag (creation sets `true`)               |
| discovery_draft            | `jsonb`       | NULL     | NULL     | Runtime-validated `DiscoveryDraftSchema` (canonical draft)   |
| confirmed_discovery        | `jsonb`       | NULL     | NULL     | Runtime-validated `ConfirmedDiscoveryContextSchema` (P05)    |
| tech_stack_draft           | `jsonb`       | NULL     | NULL     | Runtime-validated `ProjectTechStackDraftSchema` (P05)        |
| feature_generation_handoff | `jsonb`       | NULL     | NULL     | Runtime-validated `FeatureGenerationHandoffSchema` (P05)     |
| revision                   | `integer`     | NOT NULL | 0        | Optimistic-concurrency revision for canonical metadata       |
| discovery_write_revision   | `integer`     | NOT NULL | 0        | Monotonic write concurrency revision for Discovery (P05)     |
| tech_stack_write_revision  | `integer`     | NOT NULL | 0        | Monotonic write concurrency revision for Tech Stack (P05)    |
| created_at                 | `timestamptz` | NOT NULL | now()    | Server-managed creation timestamp                            |
| updated_at                 | `timestamptz` | NOT NULL | now()    | Server-managed metadata update timestamp                     |
| archived_at                | `timestamptz` | NULL     | NULL     | Present iff `lifecycle = 'archived'`                         |
| deleted_at                 | `timestamptz` | NULL     | NULL     | Provisional reversible deletion marker (UD04 unresolved)     |

**Constraints:** check constraints enforce lifecycle values, planning-stage values, `revision >= 0`, `discovery_write_revision >= 0`, `tech_stack_write_revision >= 0`, non-blank name, and archive-metadata coherence.
**Foreign key:** `owner_id` → `accounts(id)` `ON DELETE restrict` (account deletion remains governed by D29/future domains).
**Indexes:** primary key on `id`; `ix_projects_owner_deleted_at` on `(owner_id, deleted_at)`.
**Ownership:** Application account (`owner_id`), enforced in every query predicate by the authenticated session account.
**Deletion:** Provisional reversible soft delete (`deleted_at`): excluded from lists/reads/mutations, retained without purge; final retention policy is UD04 (unresolved).
**Sensitivity:** User content — not in telemetry
**Phase:** P04 (extended by P05)

P05 stores Discovery draft, confirmed Discovery, Tech Stack draft, and Feature Generation handoff as JSONB columns on `projects` with two separate monotonic write revisions (`discovery_write_revision`, `tech_stack_write_revision`). P04 advanced rows without these values are preserved (NULL/0). Deferred workspace artifact fields (Feature Canvas, PRD, AC, Design, Build, assistant state, deferred previews) remain in the transitional browser-local overlay (`specenter.project-artifacts.v1`) until P07–P10 own them; retired P05 fields in legacy overlays are ignored and preserved raw. `mainPreview`/`acceptancePreview`/`taskGraphPreview` in the client contract are derived presentation fields, not canonical columns. See `docs/backend/planning-persistence.md`.

### Entity: `prd_documents` (IMPLEMENTED in P08)

One current Spec per project (`src/db/schema/workspace.ts`, migration `0007` + `0008`).

| Field                         | Type          | Nullable | Default           | Description                                           |
| ----------------------------- | ------------- | -------- | ----------------- | ----------------------------------------------------- |
| id                            | `uuid`        | NOT NULL | gen_random_uuid() | Primary key                                           |
| project_id                    | `text`        | NOT NULL | —                 | FK to projects.id (ON DELETE restrict)                |
| document_revision             | `text`        | NOT NULL | —                 | Content digest of the current document                |
| meaningful_revision           | `text`        | NOT NULL | —                 | Semantic (presentation-stripped) requirement revision |
| write_revision                | `integer`     | NOT NULL | 0                 | Monotonic write-concurrency revision                  |
| content                       | `jsonb`       | NOT NULL | —                 | Validated Tiptap `PrdJsonNode` document               |
| section_mappings              | `jsonb`       | NOT NULL | —                 | Validated `PrdSectionMapping[]`                       |
| acknowledged_context_revision | `text`        | NULL     | NULL              | Upstream context revision the user acknowledged       |
| source_discovery_revision     | `text`        | NOT NULL | —                 | Canonical Discovery revision at generation            |
| source_stack_revision         | `text`        | NOT NULL | —                 | Canonical Tech Stack revision at generation           |
| source_feature_revision       | `text`        | NOT NULL | —                 | Canonical Feature Canvas revision at generation       |
| main_preview                  | `jsonb`       | NOT NULL | —                 | Derived library preview                               |
| created_at / updated_at       | `timestamptz` | NOT NULL | now()             | Server timestamps                                     |

**Constraints:** unique `project_id`; `write_revision >= 0`.
**Phase:** P08

### Entity: `prd_versions` (IMPLEMENTED in P08)

Immutable Spec snapshots. Never updated by autosave, checkpoint or restoration.

| Field                          | Type          | Nullable | Default           | Description                                        |
| ------------------------------ | ------------- | -------- | ----------------- | -------------------------------------------------- |
| id                             | `uuid`        | NOT NULL | gen_random_uuid() | Primary key                                        |
| project_id                     | `text`        | NOT NULL | —                 | FK to projects.id (ON DELETE restrict)             |
| document_id                    | `uuid`        | NOT NULL | —                 | FK to prd_documents.id                             |
| sequence                       | `integer`     | NOT NULL | —                 | Monotonic per-document ordering                    |
| revision / meaningful_revision | `text`        | NOT NULL | —                 | Snapshot revisions                                 |
| content / section_mappings     | `jsonb`       | NOT NULL | —                 | Snapshot document and mappings                     |
| source                         | `text`        | NOT NULL | —                 | generated, manual, ai-assisted, restored           |
| title                          | `text`        | NOT NULL | —                 | Human-readable snapshot label                      |
| restored_from_version_id       | `uuid`        | NULL     | NULL              | Restoration origin                                 |
| operation_id                   | `uuid`        | NULL     | NULL              | Durable generation operation (unique when present) |
| source_*_revision              | `text`        | NULL     | NULL              | Historical planning source provenance              |
| acknowledged_context_revision  | `text`        | NULL     | NULL              | Historical acknowledgment                          |
| created_at                     | `timestamptz` | NOT NULL | now()             |                                                    |

**Constraints/indexes:** unique `(document_id, sequence)`; partial unique
`operation_id`; `sequence >= 1`; source enum check; index on `(project_id, created_at)`.
**Retention:** UD05 unresolved; no pruning implemented.
**Phase:** P08

### Entity: `ac_documents` and `ac_versions` (IMPLEMENTED in P08)

`ac_documents` holds one current AC artifact per project: `revision` (semantic
criteria digest), `write_revision`, `criteria`, optional `document`
(`AcGeneratedDocument`), `source` (`AcWorkspaceSource`), `next_display_number`,
`partial_generation`, Spec source revisions (`source_prd_revision`,
`source_meaningful_prd_revision`, `source_feature_revision`),
`acknowledged_prd_revision`, `affected_requirement_ids`,
`source_requirement_digests`, stored `acceptance_preview`, and timestamps.
Unique `project_id`; checks `write_revision >= 0`, `next_display_number >= 1`.

`ac_versions` holds immutable AC snapshots with the same content fields plus
`sequence`, `source`, `title`, historical Spec source revisions,
`next_display_number`, `restored_from_version_id` and `operation_id`.
Unique `(ac_document_id, sequence)` and partial unique `operation_id`.

**Ownership:** through `project_id`; no cross-project version attachment.
**Deletion:** project deletion remains provisional soft delete (UD04); FKs restrict
while retention is unresolved.
**Sensitivity:** user content — not in telemetry.
**Phase:** P08

### Entities: `design_directions`, `design_artifacts`, `design_versions` (IMPLEMENTED in P09)

Schema `src/db/schema/design.ts`, migration `0009_shocking_martin_li.sql`.

`design_directions` holds one current Design Direction per project: `direction`
(validated `ProjectDesignDirection`), semantic `revision`, integer
`write_revision`, timestamps. Unique `project_id`; non-negative write revision.

`design_artifacts` holds one current Design artifact per project: `version_id`
(content version identity), `content_revision`, `write_revision` (content),
`layout_revision` (independent layout), `design_direction` snapshot,
`source_references` (`ProjectDesignSourceReferences`), content `screens`
(`DesignScreen[]` without layout fields) and `layout` (frame positions, devices,
canvas viewport/selection). Unique `project_id`; non-negative content/layout
revisions.

`design_versions` holds immutable historical content snapshots: `artifact_id`,
`sequence`, `version_id`, `content_revision`, `screens`, `design_direction`,
`source_references`, `source` (`generated`, `manual`, `ai-assisted`,
`restored`), `title`, `operation_id` (partial unique generation acceptance),
`restored_from_version_id`, `created_at`. Unique `(artifact_id, sequence)`;
sequence `>= 1`.

**Ownership:** through `project_id` (`ON DELETE restrict` while UD04/UD05/UD06
are unresolved); no cross-project artifact or version attachment.
**Revision strategy:** content and layout have separate monotonic write
revisions; `version_id` advances only on content changes.
**Security:** stored HTML is untrusted and validated before persistence; it is
never rendered in the application DOM.
**Sensitivity:** user content.
**Phase:** P09. Deferred Design proposal metadata remains in the browser
overlay.

### Entities: `task_artifacts`, `task_versions` (IMPLEMENTED in P10)

Schema `src/db/schema/build.ts`, migration `0010_familiar_meggan.sql`.

`task_artifacts` holds one current Build workspace per project: plan content
(`tasks`, `phases`, `next_display_number`, `plan_revision`), implementation
progress (task status/provenance plus `progress_revision`), layout
(`positions`, `viewport`, `viewport_initialized`, `active_view`,
`selected_task_id`), captured `source_references`
(`ProjectBuildSourceReferences`), an optional `review_acknowledged_revision`,
and three independent monotonic integer write revisions
(`plan_write_revision`, `progress_write_revision`, `layout_revision`).
Unique `project_id`; non-negative revision and display-number checks; bounded
`active_view` values.

`task_versions` holds immutable plan snapshots: `artifact_id`, `sequence`,
`plan_revision`, `tasks`, `phases`, `positions`, historical
`source_references`, `source` (`generated`, `manual`, `ai-assisted`,
`restored`), `title`, `operation_id` (partial unique generation acceptance),
`proposal_id` (partial unique per artifact), `restored_from_version_id`,
`created_at`. Unique `(artifact_id, sequence)`; sequence `>= 1`.

**Ownership:** through `project_id` (`ON DELETE restrict` while UD04/UD05/UD06
are unresolved); no cross-project artifact or version attachment.
**Revision strategy:** plan, progress and layout each have their own integer
write revision; status changes never invalidate the plan and layout writes
never touch content/progress.
**Sensitivity:** user content.
**Phase:** P10. Build Assistant conversations/proposals and prototype CLI state
remain in the browser overlay.

### Entity: `execution_operations` (IMPLEMENTED in P06)

| Field                | Type          | Nullable | Default           | Description                                                                                                    |
| -------------------- | ------------- | -------- | ----------------- | -------------------------------------------------------------------------------------------------------------- |
| id                   | `uuid`        | NOT NULL | gen_random_uuid() | Primary key; stable operation id                                                                               |
| account_id           | `uuid`        | NOT NULL | —                 | FK to `accounts.id` (application owner)                                                                        |
| project_id           | `text`        | NULLABLE | NULL              | Optional FK to `projects.id`; null for account-scoped idea analysis                                            |
| operation_type       | `text`        | NOT NULL | —                 | One of `AI_OPERATION_TYPE_VALUES`                                                                              |
| execution_mode       | `text`        | NOT NULL | —                 | `interactive` or `worker`                                                                                      |
| status               | `text`        | NOT NULL | `queued`          | `queued`, `running`, `succeeded`, `failed`, `cancellation_requested`, `cancelled`                              |
| model_id             | `text`        | NOT NULL | —                 | Server-resolved model id                                                                                       |
| provider             | `text`        | NOT NULL | `9router`         | Provider identifier                                                                                            |
| request_fingerprint  | `text`        | NOT NULL | —                 | Deterministic request/input hash for idempotency conflicts                                                     |
| source_revisions     | `jsonb`       | NOT NULL | `{}`              | Trusted source revision digests captured at start                                                              |
| attempt_count        | `integer`     | NOT NULL | 0                 | Number of provider attempts started                                                                            |
| worker_job_id        | `text`        | NULLABLE | NULL              | pg-boss job correlation id (the job id equals the operation id for new dispatches)                             |
| execution_owner      | `text`        | NULLABLE | NULL              | P11 execution owner identity                                                                                   |
| execution_generation | `integer`     | NOT NULL | 0                 | P11 fencing token advanced on every claim/recovery                                                             |
| lease_expires_at     | `timestamptz` | NULLABLE | NULL              | P11 database-timed execution lease expiry                                                                      |
| last_heartbeat_at    | `timestamptz` | NULLABLE | NULL              | P11 last successful lease renewal                                                                              |
| dispatch_attempts    | `integer`     | NOT NULL | 0                 | P11 bounded dispatch attempts                                                                                  |
| last_dispatch_at     | `timestamptz` | NULLABLE | NULL              | P11 last dispatch attempt                                                                                      |
| recovery_attempts    | `integer`     | NOT NULL | 0                 | P11 bounded recovery attempts                                                                                  |
| last_recovery_at     | `timestamptz` | NULLABLE | NULL              | P11 last recovery transition                                                                                   |
| interruption_reason  | `text`        | NULLABLE | NULL              | P11 recovery reason (e.g. `ambiguous-provider-execution`)                                                      |
| executable_input     | `jsonb`       | NULLABLE | NULL              | Validated worker input (server-computed revisions only; added in 0005)                                         |
| result               | `jsonb`       | NULLABLE | NULL              | Validated result payload `{ operationType, result }`                                                           |
| progress             | `jsonb`       | NULLABLE | NULL              | R03 bounded provisional snapshot `{ prd?, ac?, design?, build? }`; cleared on terminal states (migration 0015) |
| progress_updated_at  | `timestamptz` | NULLABLE | NULL              | R03 last progress write timestamp                                                                              |
| error_code           | `text`        | NULLABLE | NULL              | Safe failure classification                                                                                    |
| error_message        | `text`        | NULLABLE | NULL              | Safe error message                                                                                             |
| error_detail         | `text`        | NULLABLE | NULL              | R03 safe drifted-field diagnostic (never content or provider payloads)                                         |
| created_at           | `timestamptz` | NOT NULL | now()             | Server timestamp                                                                                               |
| started_at           | `timestamptz` | NULLABLE | NULL              | First claim timestamp                                                                                          |
| completed_at         | `timestamptz` | NULLABLE | NULL              | Terminal timestamp (coherence check with status)                                                               |
| cancelled_at         | `timestamptz` | NULLABLE | NULL              | Present only when `status = 'cancelled'`                                                                       |

**Constraints:** status/mode/attempt_count checks; completion coherence check (terminal statuses require `completed_at`, active statuses forbid it); cancelled timestamp coherence; P11 non-negative generation/dispatch/recovery counters; ownership coherence (`(execution_owner is null) = (lease_expires_at is null)`, and terminal rows have no owner). Indexes: `ix_execution_operations_account_created`, `ix_execution_operations_project_id`, `ix_execution_operations_status`, partial `ix_execution_operations_recovery_candidates` on `started_at` for running/cancellation-requested rows, partial `ix_execution_operations_dispatch_candidates` on `created_at` for queued rows. Foreign keys use `ON DELETE restrict` while UD04 retention is unresolved.

### Entity: `execution_operation_attempts` (IMPLEMENTED in P06)

One row per provider attempt (including failed/invalid/cancelled/timeout attempts).

| Field               | Type          | Nullable | Default           | Description                                                                  |
| ------------------- | ------------- | -------- | ----------------- | ---------------------------------------------------------------------------- |
| id                  | `uuid`        | NOT NULL | gen_random_uuid() | Primary key                                                                  |
| operation_id        | `uuid`        | NOT NULL | —                 | FK to `execution_operations.id`                                              |
| attempt_number      | `integer`     | NOT NULL | —                 | 1-based per operation; unique with operation_id                              |
| status              | `text`        | NOT NULL | `running`         | `running`, `succeeded`, `failed`, `cancelled`, `timed_out`, `invalid_output` |
| model_id            | `text`        | NOT NULL | —                 | Attempt model id                                                             |
| provider_request_id | `text`        | NULLABLE | NULL              | Reserved correlation slot                                                    |
| input_tokens        | `integer`     | NULLABLE | NULL              | Provider-reported input tokens                                               |
| output_tokens       | `integer`     | NULLABLE | NULL              | Provider-reported output tokens                                              |
| total_tokens        | `integer`     | NULLABLE | NULL              | Provider-reported total tokens                                               |
| cached_input_tokens | `integer`     | NULLABLE | NULL              | Provider-reported cached input tokens                                        |
| reasoning_tokens    | `integer`     | NULLABLE | NULL              | Provider-reported reasoning tokens (separate detail, not double-counted)     |
| usage_status        | `text`        | NOT NULL | `missing`         | `reported`, `partial`, `missing`, `unknown`                                  |
| error_code          | `text`        | NULLABLE | NULL              | Safe attempt error classification                                            |
| started_at          | `timestamptz` | NOT NULL | now()             | Attempt start                                                                |
| completed_at        | `timestamptz` | NULLABLE | NULL              | Attempt completion                                                           |
| duration_ms         | `integer`     | NULLABLE | NULL              | Non-negative duration                                                        |

**Constraints/indexes:** unique `(operation_id, attempt_number)`; non-negative token/duration checks; valid status/usage checks; `ix_execution_operation_attempts_operation_id`.

### Entity: `usage_records` (IMPLEMENTED in P06)

Factual per-attempt usage measurement separated from commercial policy (D25/UD02).

| Field               | Type          | Nullable | Default           | Description                                                                         |
| ------------------- | ------------- | -------- | ----------------- | ----------------------------------------------------------------------------------- |
| id                  | `uuid`        | NOT NULL | gen_random_uuid() | Primary key                                                                         |
| operation_id        | `uuid`        | NOT NULL | —                 | FK to `execution_operations.id`                                                     |
| attempt_id          | `uuid`        | NOT NULL | —                 | FK to `execution_operation_attempts.id`; UNIQUE enforces idempotent finalization    |
| account_id          | `uuid`        | NOT NULL | —                 | FK to `accounts.id`                                                                 |
| project_id          | `text`        | NULLABLE | NULL              | Optional FK to `projects.id`                                                        |
| operation_type      | `text`        | NOT NULL | —                 | Operation type                                                                      |
| provider            | `text`        | NOT NULL | `9router`         | Provider identifier                                                                 |
| model_id            | `text`        | NOT NULL | —                 | Model id                                                                            |
| outcome             | `text`        | NOT NULL | —                 | Attempt outcome (`succeeded`, `failed`, `cancelled`, `timed_out`, `invalid_output`) |
| input_tokens        | `integer`     | NULLABLE | NULL              | Provider-reported input tokens                                                      |
| output_tokens       | `integer`     | NULLABLE | NULL              | Provider-reported output tokens                                                     |
| total_tokens        | `integer`     | NULLABLE | NULL              | Provider-reported total tokens                                                      |
| cached_input_tokens | `integer`     | NULLABLE | NULL              | Cached input token detail                                                           |
| reasoning_tokens    | `integer`     | NULLABLE | NULL              | Reasoning token detail                                                              |
| usage_status        | `text`        | NOT NULL | —                 | `reported`, `partial`, `missing`, `unknown`                                         |
| is_estimated        | `boolean`     | NOT NULL | false             | Always false for provider measurements                                              |
| duration_ms         | `integer`     | NULLABLE | NULL              | Attempt duration                                                                    |
| recorded_at         | `timestamptz` | NOT NULL | now()             | Measurement timestamp                                                               |

**Ownership/sensitivity:** account/project scoped; factual execution metadata only (no prompt/content, no credentials, no commercial balance). No credit conversion fields exist until UD02/P12.
**Phase:** P06

### Entity: `subscriptions`

| Field                | Type          | Nullable | Default           | Description                    |
| -------------------- | ------------- | -------- | ----------------- | ------------------------------ |
| id                   | `uuid`        | NOT NULL | gen_random_uuid() | Primary key                    |
| account_id           | `uuid`        | NOT NULL | —                 | FK to accounts.id              |
| plan_id              | `text`        | NOT NULL | 'free'            | Plan identifier                |
| status               | `text`        | NOT NULL | —                 | Subscription lifecycle status  |
| current_period_start | `timestamptz` | NOT NULL | —                 |                                |
| current_period_end   | `timestamptz` | NOT NULL | —                 |                                |
| cancelled_at         | `timestamptz` | NULLABLE | NULL              |                                |
| revision             | `integer`     | NOT NULL | 1                 | Optimistic concurrency counter |
| created_at           | `timestamptz` | NOT NULL | now()             |                                |
| updated_at           | `timestamptz` | NOT NULL | now()             |                                |

**Foreign key:** `account_id` → `accounts(id)` ON DELETE CASCADE
**Unique constraints:** `account_id` UNIQUE
**Revision strategy:** Optimistic via `revision` counter
**Sensitivity:** Billing data — limited exposure
**Phase:** P12

### Entity: `usage_balances`

| Field            | Type          | Nullable | Default           | Description               |
| ---------------- | ------------- | -------- | ----------------- | ------------------------- |
| id               | `uuid`        | NOT NULL | gen_random_uuid() | Primary key               |
| subscription_id  | `uuid`        | NOT NULL | —                 | FK to subscriptions.id    |
| monthly_granted  | `integer`     | NOT NULL | 0                 |                           |
| monthly_used     | `integer`     | NOT NULL | 0                 |                           |
| extra_purchased  | `integer`     | NOT NULL | 0                 |                           |
| extra_used       | `integer`     | NOT NULL | 0                 |                           |
| monthly_reset_at | `timestamptz` | NULLABLE | NULL              |                           |
| period_id        | `text`        | NOT NULL | —                 | YYYY-MM period identifier |
| revision         | `integer`     | NOT NULL | 1                 |                           |
| created_at       | `timestamptz` | NOT NULL | now()             |                           |
| updated_at       | `timestamptz` | NOT NULL | now()             |                           |

**Foreign key:** `subscription_id` → `subscriptions(id)` ON DELETE CASCADE
**Unique constraints:** `subscription_id` UNIQUE
**Sensitivity:** Internal
**Phase:** P06 (foundation) / P12 (full)

### Entity: `transactions`

| Field              | Type          | Nullable | Default           | Description                      |
| ------------------ | ------------- | -------- | ----------------- | -------------------------------- |
| id                 | `uuid`        | NOT NULL | gen_random_uuid() | Primary key                      |
| subscription_id    | `uuid`        | NOT NULL | —                 | FK to subscriptions.id           |
| status             | `text`        | NOT NULL | —                 | Transaction status               |
| kind               | `text`        | NOT NULL | —                 | Transaction kind                 |
| amount_minor       | `integer`     | NOT NULL | —                 | Amount in smallest currency unit |
| currency           | `text`        | NOT NULL | 'USD'             |                                  |
| provider_reference | `text`        | NULLABLE | NULL              | Midtrans transaction ID          |
| idempotency_key    | `text`        | NULLABLE | NULL              |                                  |
| created_at         | `timestamptz` | NOT NULL | now()             |                                  |
| updated_at         | `timestamptz` | NOT NULL | now()             |                                  |

**Foreign key:** `subscription_id` → `subscriptions(id)` ON DELETE CASCADE
**Indexes:** `ix_transactions_subscription_id` on `subscription_id`, `ix_transactions_provider_ref` on `provider_reference`
**Sensitivity:** Financial — limited exposure
**Phase:** P12

## State Classification and Persistence Strategy

### Durable Relational Data

- Account identity, project metadata, subscription state, transaction records, execution operation metadata.
- Read/write patterns: frequent reads, infrequent writes for most entities; project reads on every page load.
- Concurrency: optimistic with revision counters.

### Durable Structured JSONB

- Cohesive artifacts read and written as units: discovery drafts, tech stack drafts, PRD/AC/Design content, task plans.
- Rationale: these are self-contained documents with no cross-entity query requirements.
- Schema evolution: add fields to Zod schema, existing JSONB remains compatible.
- Update granularity: full document replacement for most; Design separates content from layout.

### Derived Application State

- Preview fields (mainPreview, acceptancePreview, taskGraphPreview): computed from canonical artifacts, stored for performance.
- Downstream artifact status: derived from committed artifact availability.

### Ephemeral Server Execution State

- Operation/attempt/usage tracking is durable in PostgreSQL (`execution_operations`, `execution_operation_attempts`, `usage_records`); P11 owns orphan reconciliation and operational cleanup tooling.
- Queue/job runtime state is managed by pg-boss in its own `pgboss` schema (at-least-once delivery; not recreated by Drizzle migrations).

### Browser-Local Presentation State

- Theme preference, export preference, pending idea, mock CLI connection state.
- No server persistence required.

### Test Fixtures

- Project fixtures, billing fixtures, admin test data.
- Remain in codebase for test isolation.

## Versioning Strategy

| Artifact        | Strategy                                                                                                                                   | Staleness Detection                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PRD             | `documentRevision` (content), `meaningfulRevision` (semantic), `writeRevision` (integer), immutable `prd_versions`                         | Source revisions checked on generation and acceptance; write revision on every mutation                                                                      |
| AC              | Semantic `revision`, `writeRevision` (integer), immutable `ac_versions`                                                                    | Source Spec document/meaningful revisions checked on generation and acceptance                                                                               |
| Design          | `versionId` + `contentRevision` + `writeRevision` (content), independent `layoutRevision`, direction revision, immutable `design_versions` | Source references checked on generation, acceptance and derived review state                                                                                 |
| Tasks           | `planRevision` + `progressRevision` + integer plan/progress write revisions + independent layout revision + immutable `task_versions`      | Source references checked on generation, acceptance and derived review state                                                                                 |
| Account profile | `revision` (integer) + `expectedUpdatedAt`                                                                                                 | Both checked on mutation                                                                                                                                     |
| Subscription    | `revision` (integer)                                                                                                                       | Expected revision on mutation                                                                                                                                |
| Discovery       | `computeDiscoveryRevision` content digest + `discovery_write_revision` integer                                                             | Content revision for source context; write revision + `expectedRevision` for stale writes (P05)                                                              |
| Tech Stack      | `computeStackRevision` content digest + `tech_stack_write_revision` integer                                                                | Content revision for source/handoff context; write revision + `expectedRevision` for stale writes (P05)                                                      |
| Project         | `revision` (integer)                                                                                                                       | `expectedRevision` required for rename/archive/restore/delete (P04) and P05 planning operations; task workspace save keeps its own `expectedUpdatedAt` check |

## Deletion Behavior

| Entity                      | Type                                              | Cascade                                                      | Notes                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account                     | Soft delete (deleted_at)                          | Deferred (D29)                                               | Account deletion unavailable until owning domains exist                                                                                                                                            |
| Project                     | Provisional reversible soft delete (`deleted_at`) | No physical cascade; P05 artifacts are columns on `projects` | Archive and delete are distinct; no purge/trash UI; retention is UD04 (unresolved). P05 artifact reads/mutations require parent `deleted_at IS NULL`; any future artifact tables must do the same. |
| PRD/AC/Design/Task versions | Hard delete                                       | Cascade from parent document                                 | Retain last N versions                                                                                                                                                                             |
| Execution operations        | Hard delete                                       | Orphan when project deleted                                  | Cleanup completed operations after retention period                                                                                                                                                |
| Subscriptions               | Hard delete                                       | Cascade from account                                         | Keep transaction records for audit                                                                                                                                                                 |
| Transactions                | Hard delete                                       | Keep for audit                                               | Never delete financial records                                                                                                                                                                     |

## Index Rationale

| Index                            | Entity               | Purpose                | Justification                                                              |
| -------------------------------- | -------------------- | ---------------------- | -------------------------------------------------------------------------- |
| `ix_accounts_user_id`            | accounts             | Auth lookup            | Every authenticated request resolves user → account                        |
| `ix_projects_owner_deleted_at`   | projects             | Owner-scoped listing   | Lists non-deleted projects for the authenticated account (implemented P04) |
| `ix_prd_documents_project_id`    | prd_documents        | Unique per project     | One document per project                                                   |
| `ix_design_artifacts_project_id` | design_artifacts     | Unique per project     | One artifact per project                                                   |
| `ix_execution_operations_status` | execution_operations | Status-based queries   | Worker poll for pending/running operations                                 |
| `ix_transactions_provider_ref`   | transactions         | Payment reconciliation | Midtrans webhook lookup                                                    |

## Conditional Entity Details

### Entity: `cli_agent_sessions` (conditional, P10)

| Field      | Type        | Nullable | Description                     |
| ---------- | ----------- | -------- | ------------------------------- |
| id         | uuid        | NOT NULL | Primary key                     |
| project_id | uuid        | NOT NULL | FK to projects.id               |
| status     | text        | NOT NULL | disconnected, connected, failed |
| agent_type | text        | NULLABLE | Agent identifier                |
| created_at | timestamptz | NOT NULL |                                 |
| updated_at | timestamptz | NOT NULL |                                 |

Only created if CLI/agent integration is confirmed as an active product capability.

### Entity: `audit_logs` (conditional, P13)

| Field            | Type        | Nullable | Description             |
| ---------------- | ----------- | -------- | ----------------------- |
| id               | uuid        | NOT NULL | Primary key             |
| admin_account_id | uuid        | NOT NULL | FK to accounts.id       |
| action           | text        | NOT NULL | Action identifier       |
| target_type      | text        | NULLABLE | Entity type             |
| target_id        | uuid        | NULLABLE | Entity ID               |
| details          | jsonb       | NULLABLE | Action-specific details |
| created_at       | timestamptz | NOT NULL |                         |

Only created if admin audit logging is confirmed as a requirement.

---

## P12 Billing Entities (IMPLEMENTED)

Migration `drizzle/0012_sudden_chat.sql`. All monetary amounts are integers in
the smallest currency unit with an ISO currency code (no floating point).
Ownership is `accounts.id` (never a Better Auth identity).

### Entity: `subscriptions`

One row per account (unique `account_id`). Default Free row initialized
idempotently.

| Field                   | Type        | Nullable | Description                             |
| ----------------------- | ----------- | -------- | --------------------------------------- |
| id                      | uuid        | NOT NULL | Primary key                             |
| account_id              | uuid        | NOT NULL | FK accounts.id (restrict), unique       |
| plan_id                 | text        | NOT NULL | free, starter, pro, max                 |
| status                  | text        | NOT NULL | free, active, ending, expired           |
| billing_interval        | text        | NULLABLE | monthly, yearly                         |
| period_start            | timestamptz | NULLABLE | Paired with period_end                  |
| period_end              | timestamptz | NULLABLE | Required for paid statuses              |
| cancel_at_period_end    | boolean     | NOT NULL | Non-renewal flag                        |
| scheduled_plan_id       | text        | NULLABLE | Displayed only; execution requires UD09 |
| source_payment_order_id | uuid        | NULLABLE | Provenance of the current paid period   |
| revision                | integer     | NOT NULL | Optimistic concurrency (>= 0)           |
| created_at/updated_at   | timestamptz | NOT NULL |                                         |

Checks: valid plan/status/interval, coherent period pair, paid statuses have a
period end, Free has none, non-negative revision.

### Entity: `payment_orders`

Internal payment order with an immutable purchase snapshot.

| Field                                  | Type             | Nullable | Description                                                                     |
| -------------------------------------- | ---------------- | -------- | ------------------------------------------------------------------------------- |
| id                                     | uuid             | NOT NULL | Primary key                                                                     |
| account_id                             | uuid             | NOT NULL | FK accounts.id (restrict)                                                       |
| plan_id / billing_interval / purpose   | text             | NOT NULL | subscribe/upgrade/renew                                                         |
| amount / currency                      | integer/text     | NOT NULL | Immutable snapshot of the payable amount                                        |
| provider / provider_order_id           | text             | NOT NULL | Midtrans; unique provider order id                                              |
| status                                 | text             | NOT NULL | created, pending, paid, failed, expired, refunded, partially_refunded, disputed |
| snap_token / snap_redirect_url         | text             | NULLABLE | Checkout metadata (never logged)                                                |
| expires_at                             | timestamptz      | NULLABLE |                                                                                 |
| idempotency_key                        | text             | NOT NULL | Unique per account                                                              |
| purchase_snapshot                      | jsonb            | NOT NULL | Plan, price, currency, policy version                                           |
| activation_status                      | text             | NOT NULL | not-required, pending, applied, requires-review                                 |
| activation_note                        | text             | NULLABLE | Unresolved transition reason                                                    |
| provider_status / provider_verified_at | text/timestamptz | NULLABLE | Last verified provider state                                                    |
| checkout_error                         | text             | NULLABLE | Safe internal code                                                              |
| paid_at                                | timestamptz      | NULLABLE | Coherent with terminal states                                                   |
| created_at/updated_at                  | timestamptz      | NOT NULL |                                                                                 |

Checks: valid plan/interval/purpose/status/activation status, amount > 0,
currency length, `paid_at` only for paid-family states.

### Entity: `payment_events`

Verified provider evidence processing record.

| Field                    | Type        | Nullable          | Description                                 |
| ------------------------ | ----------- | ----------------- | ------------------------------------------- |
| id                       | uuid        | NOT NULL          | Primary key                                 |
| payment_order_id         | uuid        | NOT NULL          | FK payment_orders.id (restrict)             |
| event_key                | text        | NOT NULL          | Unique deterministic deduplication identity |
| provider_status          | text        | NOT NULL          | Provider transaction status                 |
| internal_status          | text        | NOT NULL          | Internal state after processing             |
| outcome                  | text        | NOT NULL          | applied, ignored, rejected, requires-review |
| metadata                 | jsonb       | NOT NULL          | Safe provider metadata only                 |
| received_at/processed_at | timestamptz | NOT NULL/NULLABLE |                                             |

### Entity: `usage_periods`

Commercial usage period per account. `allowance` NULL means unconfigured
(never unlimited).

| Field                          | Type        | Nullable | Description                       |
| ------------------------------ | ----------- | -------- | --------------------------------- |
| id                             | uuid        | NOT NULL | Primary key                       |
| account_id                     | uuid        | NOT NULL | FK accounts.id (restrict)         |
| period_start / period_end      | timestamptz | NOT NULL | Unique (account_id, period_start) |
| policy_version                 | text        | NOT NULL | Interpreted with the ledger       |
| allowance                      | integer     | NULLABLE | Approved allowance or NULL        |
| reserved / consumed / revision | integer     | NOT NULL | Non-negative counters             |
| created_at/updated_at          | timestamptz | NOT NULL |                                   |

Checks: `period_end > period_start`, non-negative allowance/totals.

### Entity: `usage_ledger`

One commercial accounting row per logical AI operation.

| Field                 | Type        | Nullable | Description                                       |
| --------------------- | ----------- | -------- | ------------------------------------------------- |
| id                    | uuid        | NOT NULL | Primary key                                       |
| account_id            | uuid        | NOT NULL | FK accounts.id (restrict)                         |
| usage_period_id       | uuid        | NOT NULL | FK usage_periods.id (restrict)                    |
| operation_id          | uuid        | NOT NULL | FK execution_operations.id (restrict), unique     |
| entry_type            | text        | NOT NULL | reserved, settled, released                       |
| unit_amount           | integer     | NOT NULL | Commercial units (>= 0)                           |
| policy_version        | text        | NOT NULL | Historical interpretation                         |
| outcome               | text        | NULLABLE | success, failure, cancelled, interrupted, unknown |
| settled_at            | timestamptz | NULLABLE |                                                   |
| created_at/updated_at | timestamptz | NOT NULL |                                                   |

### Relationships and indexes

```text
accounts 1--1 subscriptions
accounts 1--N payment_orders 1--N payment_events
accounts 1--N usage_periods 1--N usage_ledger N--1 execution_operations
```

Indexes: account/created indexes on payment orders and the ledger, payment
status, provider order id (unique), account idempotency (unique), event key
(unique), usage period start (unique) and end, partial open-reservation index.

## P13 Administrative Entities (IMPLEMENTED)

Migration `0013_strong_killraven`.

### Entity: `account_restrictions`

Purpose: persists administrative suspension/ban decisions and their lifecycle.
Key fields: `id`, `account_id` (FK accounts), `kind` (`suspended`/`banned`), `status` (`active`/`restored`/`expired`/`superseded`), `reason`, `starts_at`, `ends_at`, `created_by_account_id`, `created_at`, `closed_at`, `closed_by_account_id`, `close_reason`, `revision`.
Constraints: one active row per account (partial unique), kind/status checks, reason length, ban has no end / suspension has a future end, closed-state coherence, revision ≥ 0.

### Entity: `admin_audit_events`

Purpose: durable append-only administrative evidence.
Key fields: `id`, `actor_account_id`, `actor_type`, `action_type`, `target_type`, `target_id`, `reason`, `previous_state`, `resulting_state`, `outcome`, `idempotency_key`, `correlation_id`, `created_at`.
Constraints: actor type/outcome checks, administrator actor coherence, unique action+idempotency key when present, actor/action/target/date indexes.

### Entity: `worker_health`

Purpose: persisted worker readiness evidence for administrative health.
Key fields: `worker_id` (PK), `state`, `started_at`, `last_heartbeat_at`, `last_recovery_at`, `last_recovery_outcome`, `stopped_at`, `updated_at`.

These tables reference canonical entities and never duplicate accounts, subscriptions, payments, usage or execution records.

# Specenter — Workflow Documentation

## Verified Project Lifecycle

```
Idea → Discovery → Tech Stack → Features → Workspace
                                              ├── PRD (Spec)
                                              ├── AC (Acceptance Criteria)
                                              ├── Design
                                              └── Build (Tasks)
```

### Stage Details

| Stage          | Entry Prerequisites             | Completion Condition                           | Notes                                   |
| -------------- | ------------------------------- | ---------------------------------------------- | --------------------------------------- |
| **Idea**       | Account created                 | Discovery draft started                        | Project created as draft                |
| **Discovery**  | Project in idea/discovery stage | Discovery confirmed → Tech Stack unlocked      | Adaptive Q&A flow                       |
| **Tech Stack** | Discovery confirmed             | Stack selections confirmed → Features unlocked | Category-based recommendation           |
| **Features**   | Tech Stack confirmed            | Feature graph complete → PRD unlocked          | Node-based canvas + Wireframe           |
| **Workspace**  | Features complete               | Planning locked                                | Artifacts become independently editable |

### Planning Stage Transitions

```
idea → discovery → tech-stack → features → workspace
  ↑        ↑            ↑            ↑
  └────────┴────────────┴────────────┘  (cannot go back from workspace)
```

- `hasCommittedPrd` locks initial planning at `workspace` stage.
- No reopening or bypassing the lock.

### Implemented Project Lifecycle (P04)

- Canonical project states: `lifecycle = 'active' | 'archived'`, `planningStage`, `isDraft`, metadata `revision`, and provisional `deletedAt`. PostgreSQL is authoritative; browser storage never determines existence, ownership, metadata, or lifecycle.
- **Rename**: owner-only, active projects only, requires matching `expectedRevision`; updates `name`/`updatedAt`/`revision` atomically. Preserves route identity and deferred artifacts without regenerating content.
- **Archive**: `active → archived` with `archivedAt`; requires `expectedRevision`. Repeated archive returns `invalid-transition`. Archived projects remain readable/listed for archive views but reject ordinary mutations (rename, workspace saves, planning transitions).
- **Restore**: `archived → active` with `archivedAt = null`; requires `expectedRevision`. Does not reset planning progress/identity or regenerate artifacts. Restoring an active project returns `invalid-transition`.
- **Delete (provisional, UD04 unresolved)**: records `deletedAt` (reversible soft delete), increments revision, excludes the project from ordinary lists/reads, rejects all ordinary mutations, and prevents recreation with the same id. No physical purge, retention worker, or trash/recovery UI exists.
- **P05 Discovery & Tech Stack persistence**: `saveDiscoveryDraft`, `completeDiscovery`, `saveTechStackDraft`, and `completeTechStackAndGenerateFeatures` are authenticated PostgreSQL operations with atomic stage transitions (`src/server/project-lifecycle.ts`, `src/server/projects/planning-store.ts`). Discovery draft saves preserve all question types/answer metadata and never regress planning stage; completion constructs and persists the canonical confirmed context and advances `discovery → tech-stack` (or preserves valid `features` state when requirements are equivalent). Tech Stack saves validate canonical confirmed Discovery/stack references/compatibility revision; completion persists the validated Feature Generation handoff and advances `tech-stack → features` atomically. Both carry `expectedRevision` + artifact `expectedWriteRevision` and serialize on the parent project row.
- **Planning transitions during deferred workspace persistence**: remaining narrow typed transitions are `feature-canvas-saved`, `planning-step-saved`, `spec-handoff-committed`, `prd-workspace-saved`, `workspace-saved`. The four obsolete P05 transition-only types are removed. `feature-canvas-saved`, `planning-step-saved`, and `spec-handoff-committed` require active `features` stage and a complete consistent P05 source chain (confirmed Discovery + Tech Stack draft + handoff); `prd-workspace-saved` requires the project already at `workspace` (so no transition can bypass P05 to enter later stages). Deferred artifact content remains browser-local and is not fully server-validated.
- Deferred workspace artifacts (Feature Canvas, Wireframe, PRD, AC, Design, Build, assistant state) remain in the account/project-scoped transitional overlay `specenter.project-artifacts.v1` until P07–P10 migrate them. Retired P05 fields are ignored by active reads/writes and canonical PostgreSQL values always win. Cross-device synchronization is available for Discovery/Tech Stack only.

## Artifact Dependencies

```
Discovery ──→ Tech Stack ──→ Feature Canvas ──→ PRD ──→ AC ──→ Design ──→ Build
                                                                             │
                                                                             └── Export
```

### Prerequisite Chain

| Artifact       | Requires                               | Notes                                  |
| -------------- | -------------------------------------- | -------------------------------------- |
| Discovery      | —                                      | First planning artifact                |
| Tech Stack     | Discovery confirmed                    |                                        |
| Feature Canvas | Tech Stack confirmed                   | Includes Wireframe (integrated view)   |
| PRD            | Feature Canvas complete                |                                        |
| AC             | PRD committed                          |                                        |
| Design         | PRD committed + AC committed           | Optional — non-UI projects skip        |
| Build          | AC + (Design or Design not-applicable) | Legacy task plans exist without Design |

### Artifact Availability

Derived from `resolveArtifactAvailability` — checks committed artifact existence, not draft or generation state.

## Supported Generation Operations

| Operation                 | Input                | Output                       | Streaming | AI Required |
| ------------------------- | -------------------- | ---------------------------- | --------- | ----------- |
| Discovery analysis        | Idea description     | Analysis, adaptive questions | No        | Yes (P06)   |
| Discovery revision        | Answers              | Updated analysis             | No        | Yes (P06)   |
| Tech stack recommendation | Discovery context    | Stack recommendations        | No        | Yes (P06)   |
| Tech stack revision       | Selection changes    | Updated recommendations      | No        | Yes (P06)   |
| Feature canvas generation | Stack selections     | Feature/subfeature graph     | No        | Yes (P06)   |
| Feature canvas revision   | Graph edits          | Updated graph                | No        | Yes (P06)   |
| PRD generation            | Feature graph        | PRD document                 | Yes       | Yes (P06)   |
| PRD assistant revision    | PRD + instruction    | Document changes             | Yes       | Yes (P06)   |
| AC generation             | PRD document         | AC document                  | Yes       | Yes (P06)   |
| AC missing generation     | Partial AC           | Completed AC                 | Yes       | Yes (P06)   |
| AC assistant revision     | AC + instruction     | Document changes             | Yes       | Yes (P06)   |
| Design generation         | PRD + AC             | Design artifact (screens)    | No        | Yes (P06)   |
| Design assistant revision | Design + instruction | Screen changes               | Yes       | Yes (P06)   |
| Task generation           | AC + features        | Task plan                    | Yes       | Yes (P06)   |
| Task assistant revision   | Tasks + instruction  | Task changes                 | Yes       | Yes (P06)   |

### Non-AI Deterministic Operations

| Operation                   | Description                               | Phase   |
| --------------------------- | ----------------------------------------- | ------- |
| Proposal review             | Local diff/validation of proposed changes | P08–P10 |
| Artifact export             | Format conversion and packaging           | P10     |
| Project preview computation | Derived preview fields                    | P04     |

## Transaction Boundaries

### Project Creation (P04 implemented)

```
1. Authenticate Better Auth session → resolve application account accounts.id
2. Validate CreateDraftProjectInputSchema (name, description, discoveryDraft, optional projectId)
   — reject unexpected fields such as ownerId/lifecycle/revision/timestamps
3. INSERT projects (id, owner_id, name, description, lifecycle='active',
   planning_stage='discovery', is_draft=true, discovery_draft, revision=0,
   created_at/updated_at from server, archived_at=null, deleted_at=null)
   — duplicate client id: same owner + identical payload returns existing;
     otherwise conflict (never overwrite/claim/resurrect)
4. RETURN canonical project (validated CanonicalProjectRecord)
```

Project-limit enforcement (UD03/plan entitlements) is deferred to P12 because no approved server-authoritative subscription source exists; browser mock subscription state is never trusted. New accounts receive an empty canonical library (no fixtures).

### Discovery Completion (P05 implemented)

```
1. Authenticate session → application account accounts.id
2. Validate CompleteDiscoveryInputSchema (projectId, draft, expectedRevision, expectedWriteRevision)
3. BEGIN transaction; SELECT authorized non-deleted project row FOR UPDATE
4. Check lifecycle (archived), workspace lock, expected metadata + discovery write revisions
5. Validate draft content (question/answer refs, required answers, resolved conflicts)
6. Construct canonical ConfirmedDiscoveryContext server-side from draft + project + contextual defaults
7. Recompute content revision; preserve compatible handoff/features for equivalent requirements, or clear outdated handoff / return to tech-stack when requirements changed
8. UPDATE projects: discovery_draft, confirmed_discovery, discovery_write_revision+1,
   planning_stage (tech-stack/features), is_draft=true, updated_at, fields from above
9. COMMIT; RETURN validated CanonicalProjectRecord
```

### Tech Stack Completion (P05 implemented)

```
1. Authenticate session → application account accounts.id
2. Validate CompleteTechStackInputSchema (projectId, stack draft, handoff, expected revisions)
3. BEGIN transaction; SELECT authorized non-deleted project row FOR UPDATE
4. Check lifecycle, workspace lock, idempotent operationId retry or expected revisions
5. Require persisted confirmed Discovery; validate stack refs/custom tech/categories/required selections
6. Recompute stackRevision; reject stale/mismatched compatibility; reject conflicts (never convert statuses)
7. Validate handoff identity/source copies/revisions/seed-node hierarchy + decomposition; build canonical handoff
8. UPDATE projects: tech_stack_draft, feature_generation_handoff, tech_stack_write_revision+1,
   planning_stage='features', is_draft=true, updated_at, revision when metadata changed
9. COMMIT; RETURN validated CanonicalProjectRecord
```

### Artifact Publication (e.g., PRD generation result → committed)

```
1. Authenticate + authorize (owner)
2. Read source revision (feature canvas revision)
3. Validate AI output against schema
4. BEGIN transaction
5. INSERT prd_document (if first) OR UPDATE (with revision check)
6. INSERT prd_version (snapshot)
7. UPDATE project: planning stage if needed, preview
8. COMMIT
```

### Version Restoration

```
1. Authenticate + authorize (owner)
2. Read target version snapshot
3. BEGIN transaction
4. UPDATE current document with restored content (new revision)
5. INSERT new version entry (source='restored')
6. COMMIT
```

### Assistant-Generated Mutation

```
1. Verify proposal is 'ready'
2. Check base revision matches current
3. BEGIN transaction
4. Apply proposal changes to artifact
5. Advance revision
6. Mark proposal as 'applied'
7. Archive previous revision checkpoint
8. COMMIT
```

### Usage Reservation

```
1. Check entitlement (plan, status)
2. Check balance (monthly + extra >= requested)
3. BEGIN transaction
4. UPDATE usage_balance (reserve amount)
5. INSERT execution_operation (status='pending')
6. COMMIT
```

### Payment Webhook

```
1. Verify signature (Midtrans webhook)
2. Idempotency check (provider reference)
3. BEGIN transaction
4. UPDATE transaction status
5. UPDATE subscription (plan, period, status)
6. INSERT invoice
7. COMMIT
```

## Revision Semantics

### Autosave Behavior

- Discovery/Tech Stack drafts are saved from the planning UIs with server write-revision preconditions. Client saves are serialized/drained so each save uses the write revision returned by the previous accepted save; completion waits for pending saves and submits the latest snapshot atomically. Stale saves are rejected, never silently retried with a fresh revision.
- PRD workspace state is saved periodically during editing.
- Only `meaningfulRevision` advances on explicit commit/save; autosave updates `documentRevision`.
- AC workspace state saves on edit with `revision` check.
- Task workspace saves with `expectedUpdatedAt` staleness check.

### Regeneration Behavior

- Regeneration of an artifact requires the source context revision.
- If source has changed since original generation, the existing generated artifact is marked as stale but NOT automatically deleted.
- User must explicitly trigger regeneration; user edits are preserved.

### Restore Behavior

- Version history allows browsing previous snapshots.
- Restoring creates a new version with the old content and `source='restored'`.
- Restore does not delete intermediate versions.

## Concurrency Conflicts

### Scenario: User edits PRD while regeneration completes

1. User starts editing → workspace state updated (new `documentRevision`)
2. Background regeneration completes with old `documentRevision`
3. Save is rejected: `outdated` — regeneration result is discarded
4. User is notified that regeneration result could not be applied

### Scenario: Two tabs editing the same artifact

1. Tab A saves → `documentRevision` advances
2. Tab B saves with old `documentRevision` → rejected as `outdated`
3. Tab B must reload to get latest revision

## Cancellation

- Generation operations accept `AbortSignal`.
- Cancellation sets `execution_operation.status = 'cancelled'`.
- Cancelled operations do not create artifacts.
- No phantom progress or partially saved state.

## Failure Recovery

| Failure                     | Behavior                                           | Recovery                             |
| --------------------------- | -------------------------------------------------- | ------------------------------------ |
| Provider error (retryable)  | Mark operation as failed, record error             | Manual retry or automatic (P11)      |
| Provider error (fatal)      | Mark operation as failed                           | User notification                    |
| Output validation failure   | Mark operation as failed, discard output           | User notification + re-generation    |
| Source revision mismatch    | Reject save, return `stale` / `invalid`            | User reloads / refreshes             |
| Stale artifact write        | Reject save, return `stale`; local input preserved | User reloads / retries same snapshot |
| Database connection failure | Return 503                                         | Automatic reconnect (pg pool)        |
| Idempotency violation       | Return existing result                             | Safe to retry                        |

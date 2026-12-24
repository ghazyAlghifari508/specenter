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
- Deferred workspace artifacts (assistant conversations/proposals, Build Assistant metadata and prototype CLI state) remain in the account/project-scoped transitional overlay `specenter.project-artifacts.v1` until the Workspace Assistant migrates. Feature Canvas/Wireframe (P07), Spec/AC (P08), Design content/direction/layout/history (P09) and Build plan/progress/layout/history (P10) are canonical PostgreSQL. Retired overlay fields are ignored by active reads/writes and canonical PostgreSQL values always win. Cross-device synchronization is available for everything canonical.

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

| Operation                          | Input                                    | Output                                                | Streaming                                            | Implementation Status                                                                                                                                                                                                                      |
| ---------------------------------- | ---------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Discovery analysis                 | Idea description                         | Validated category/name/summary                       | No                                                   | Implemented P06 (`discovery.analyze-idea`, account-scoped); R01 returns no questions                                                                                                                                                       |
| Discovery follow-up question batch | Idea + all six basic questions/answers   | Validated 0–6 follow-up questions                     | No                                                   | Implemented P06, consolidated in R01 (`discovery.generate-follow-up-questions`): one batch after the final basic answer                                                                                                                    |
| Discovery single recommendation    | Current question + relevant context      | Validated `DiscoveryAnswer` recommendation            | No                                                   | Implemented P06, focused request in R01                                                                                                                                                                                                    |
| Discovery recommend-all            | Current phase + all available questions  | Validated batch for unanswered questions in the phase | No                                                   | Implemented P06, one batch request in R01 (no second follow-up recommendation call)                                                                                                                                                        |
| Tech stack recommendation          | Confirmed Discovery                      | Validated `TechStackBaseline`                         | No                                                   | Implemented P06 (interactive and durable worker mode)                                                                                                                                                                                      |
| Tech stack category retry          | Confirmed Discovery + category           | One validated `StackSelectionItem`                    | No                                                   | Implemented P06                                                                                                                                                                                                                            |
| Feature / Scope Generation         | Canonical Discovery and saved Tech Stack | Validated Feature Generation handoff + canvas         | No                                                   | P07 durable worker operation; R02 opens the Scope workspace immediately, uses a server-derived idempotent operation id, fences acceptance by canvas write revision, and allows regeneration at `features` stage                            |
| PRD (Spec) generation              | Feature graph / instruction              | PRD document                                          | Progressive (persisted provisional sections, polled) | R03 durable `spec.generate-document`: server-authoritative registration, explicit Wireframe include/skip decision, captured source snapshot, progressive read-only preview, canonical acceptance with drift detail, editable accepted Spec |
| AC generation                      | PRD document / instruction               | AC document                                           | Progressive (validated criteria, polled)             | P08 durable `ac.generate-criteria`; R03 progressive validated criteria, canonical acceptance with drift detail                                                                                                                             |
| Design generation                  | PRD + AC / instruction                   | Screens                                               | Progressive (validated screens, polled)              | P09 durable `design.generate-screens` (multi-call); R03 progressive sandboxed screens, canonical acceptance with drift detail                                                                                                              |
| Build plan generation              | AC + features + Design / instruction     | Build plan                                            | Progressive (validated phases/tasks, polled)         | P10 durable `build.generate-plan`; R03 progressive dependency-closed phases/tasks, canonical acceptance with drift detail                                                                                                                  |

Workspace Assistant chat responses are served by the configured provider
(`workspace.assist`); structured proposals still require explicit approval and
revision checks before applying.

Spec generation treats the Wireframe as optional but never implicit. A
Wireframe artifact means `included`; without one, the user must confirm
`skipped`, which is persisted as `projects.wireframe_decision` bound to the
current Feature Canvas hierarchy revision. Registration without a Wireframe or
a current skipped decision fails safely with `wireframe-decision-required`.
After acceptance, the canonical Spec is directly editable through the existing
Spec save contract (`saveSpecDocument`, expected write revision); provisional
and historical previews remain read-only.

### Non-AI Deterministic Operations

| Operation                                            | Description                                                               | Phase   |
| ---------------------------------------------------- | ------------------------------------------------------------------------- | ------- |
| Discovery baseline/questions/sequence reconciliation | System-owned questions and local sequence/answer reconciliation           | P05–P06 |
| Tech Stack compatibility evaluation                  | Deterministic conflict/unverified/compatible rules                        | P05–P06 |
| Wireframe initialization                             | Deterministic screen and section derivation from canonical Feature Canvas | P07     |
| Proposal review                                      | Local diff/validation of proposed changes                                 | P08–P10 |
| Artifact export                                      | Format conversion and packaging                                           | P10     |
| Project preview computation                          | Derived preview fields                                                    | P04     |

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

### AI Operation Tracking and Worker Dispatch (P06 implemented)

- Interactive operations register `execution_operations` (`queued`) with owner/project/type/mode/model/fingerprint/source revisions, then atomically claim `queued → running`. Each provider attempt inserts an `execution_operation_attempts` row (unique attempt number) and records `usage_records` idempotently per attempt in the same transaction.
- Terminal transitions are atomic conditional updates: success only from `running`; failure from `queued`/`running`; cancellation request moves `queued → cancelled` and `running → cancellation_requested`; cancellation_requested finalizes to `cancelled`. Terminal rows are never overwritten.
- Durable operations store validated `executable_input` revisions on the operation row and enqueue a minimal `{ operationId }` pg-boss job. There is no cross-store transaction claim: the operation row is the dispatch intent, the pg-boss job id equals the operation id, and bounded reconciliation retries a missing or terminal job. `worker_job_id` persistence is best-effort after enqueue.
- Worker validates executable input/ownership/context/revisions before claiming, then executes the shared boundary under a renewed lease, records attempts/usage, re-checks freshness, and finalizes with fencing. Duplicate job delivery skips once non-queued.
- AI operations never write canonical project artifacts directly; accepted results are persisted through the artifact-specific canonical acceptance stores (P05 for planning, P08–P10 for Spec/AC/Design/Build).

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

### Artifact Publication (P08/P09 implemented: generation result → committed)

```
1. Authenticate + authorize (owner, active project, workspace permission)
2. Load the successful durable operation (owner, project, type, succeeded)
3. Parse the stored server result (never a browser document)
4. BEGIN transaction; lock project + source artifacts + target artifact rows
   (project → Spec → AC → Design Direction → Design artifact)
5. Re-verify canonical source revisions against the executable input
6. Verify target eligibility (no overwrite of an existing artifact on the initial path)
7. Upsert the current document/artifact (write revision + 1)
8. INSERT the initial immutable version (generated, operation identity)
9. Update previews, downstream freshness, planning handoff/stage where applicable
10. COMMIT; duplicate acceptance returns current state
```

### Design Content and Layout Mutations (P09 implemented)

```
Content: lock project → artifact; check baseVersionId + write revision;
         validate merged HTML; archive superseded version; advance
         versionId/write revision; bump project revision.
Layout:  lock project → artifact; check layout revision; validate frame
         membership/coordinates/device/zoom/selection; advance only
         layout revision; no history, no AI usage, no project revision.
```

### Build Workspace Mutations (P10 implemented)

```
Plan:     lock project → Build artifact; check plan write revision; apply one
          narrow domain command (edit/add/remove/duplicate/split/dependencies/
          acknowledge) to the locked current tasks; validate references and the
          complete dependency graph; advance plan write revision (plus progress
          and layout revisions when task membership changed); bump project revision.
Progress: lock project → Build artifact; check progress write revision; apply a
          status change (server timestamp, manual provenance) or validate board
          ordering; advance only progress revision.
Layout:   lock project → Build artifact; check layout revision; validate
          positions/viewport/zoom/active view/selection; advance only layout
          revision; no history, no AI usage, no project revision.
```

### Build Generation and Acceptance (P10 implemented)

```
1. Authenticate → owner-scoped workspace project (active, workspace stage)
2. Resolve canonical Spec, AC, Feature Canvas, Tech Stack and applicable Design;
   enforce AC freshness/validity/coverage and Design prerequisite
3. Register durable build.generate-plan operation with server-computed revisions
4. Worker: claim → execute one bounded structured call with repair → validate
   references/graph → re-check sources → persist result/usage → finalize
5. Acceptance (separate transaction): lock project → Spec → AC → Design → Build;
   verify stored successful operation + all source revisions; reject an existing
   artifact unless this exact operation was already accepted; insert artifact,
   initial layout, board order, progress and generated version; COMMIT
```

### Version Restoration (P08/P09/P10 implemented)

```
1. Authenticate + authorize (owner)
2. BEGIN transaction; lock project + document; verify expected write revision
3. Load the immutable historical snapshot by id AND document membership
4. Archive the current revision when it is not already archived
5. UPDATE the current document with the snapshot (new write revision)
6. INSERT a new version entry (source='restored', restored_from_version_id)
7. Design: restore historical direction/provenance and reconcile layout by screen id
   Build: keep newer progress for unchanged task scope, reset changed tasks to
          To do with review, reconcile map positions by stable task id
8. Recompute downstream drift; COMMIT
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

### Usage Reservation (P12, only when a commercial policy is enabled)

```
1. Registration transaction:
   a. INSERT execution_operation (idempotent by operation id)
   b. Resolve effective subscription (canonical state, server time)
   c. Ensure usage_period (account + period start, idempotent)
   d. INSERT usage_ledger (operation_id unique, entry_type='reserved')
   e. UPDATE usage_periods
      SET reserved = reserved + cost
      WHERE allowance - reserved - consumed >= cost   -- single conditional UPDATE
   f. COMMIT (operation and reservation together)
2. Provider execution (no database lock held)
3. Terminal settlement:
   a. Guarded UPDATE usage_ledger reserved -> settled|released (by policy)
   b. UPDATE usage_periods (reserved - amount, consumed + amount if settled)
   c. COMMIT
4. Recovery cycle reconciles terminal operations with open reservations
```

Under the shipped policy (disabled) no reservation is created and the interim
authenticated planning access applies unchanged.

### Payment Webhook (P12)

```
1. Bound body size, safe JSON parse, strict provider schema
2. Verify sha512(order_id + status_code + gross_amount + server_key)
   with a timing-safe comparison
3. Fetch official provider status (authority; notification is a trigger)
4. BEGIN transaction
5. Lock subscriptions row, then payment_orders row (consistent order)
6. INSERT payment_events (deterministic event_key, on conflict -> duplicate)
7. Validate provider order identity, amount and currency against the order
8. Map documented provider status -> internal payment state (no regression)
9. If verified paid: activate subscription atomically
   (idempotent per activation_status; unresolved transitions -> requires-review)
10. Update event outcome, COMMIT (respond 200 only after commit)
```

Invalid signature -> 401; invalid payload -> 400; provider unavailable -> 503
(provider retries). No raw payload is stored or logged.

## Revision Semantics

### Autosave Behavior

- Discovery/Tech Stack drafts are saved from the planning UIs with server write-revision preconditions. Client saves are serialized/drained so each save uses the write revision returned by the previous accepted save; completion waits for pending saves and submits the latest snapshot atomically. Stale saves are rejected, never silently retried with a fresh revision.
- PRD workspace state is saved periodically during editing.
- Only `meaningfulRevision` advances on explicit commit/save; autosave updates `documentRevision`.
- AC workspace state saves on edit with `revision` check.
- Design content saves with `baseVersionId` + `expectedWriteRevision`; Design layout saves with `expectedLayoutRevision` on a debounced interaction boundary (never per pointer move). Layout never advances content.
- Task workspace plan saves require `planWriteRevision`; progress saves require
  `progressWriteRevision`; layout saves require `layoutRevision`. A stale write
  is rejected explicitly. A status change never invalidates the plan, and a
  layout change never creates a plan revision.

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

## Cancellation (P06 implemented, hardened in P11)

- Interactive transports forward `AbortSignal` to provider calls; in-process active controllers abort on authenticated cancellation requests.
- Persistent cancellation: `queued` → `cancelled`; running → `cancellation_requested` (worker monitors every 500ms and aborts the provider signal) → `cancelled`. Cancellation wins over success; success cannot commit after cancellation requested the state transition.
- Cancelled/failed/timed-out attempts record unknown/missing usage honestly; no success toast or partially saved artifact is produced. Provider cancellation is best-effort; upstream billing/computation may not stop immediately.
- P11: a cancellation-requested operation whose worker disappears is finalized as cancelled by recovery after lease expiry; fenced finalization prevents an old worker from overwriting the terminal cancellation.

## Failure Recovery (P11 implemented)

| Failure                     | Behavior                                                                                                      | Recovery                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Provider error (retryable)  | Bounded operation attempts (AI SDK/pg-boss retries disabled); record every attempt/usage; fail when exhausted | Manual retry/user notification             |
| Provider error (fatal)      | Mark operation as failed with safe error code                                                                 | User notification                          |
| Output validation failure   | Bounded repair attempts; discard output atomically if exhausted (`invalid-output`)                            | User retry/re-generation                   |
| Source revision mismatch    | Reject result with `stale`, leave persisted artifacts unchanged                                               | User reloads/refreshes                     |
| Stale artifact write        | Reject save, return `stale`; local input preserved                                                            | User reloads / retries same snapshot       |
| Database connection failure | Return safe unavailable failure                                                                               | Automatic reconnect (pg pool)              |
| Idempotency violation       | Matching retry returns existing/result; conflicting account/project/type/fingerprint returns `conflict`       | Safe to retry same request                 |
| Duplicate worker delivery   | Non-queued operation skipped without provider call                                                            | Safe at-least-once delivery                |
| Missing/terminal queue job  | Bounded dispatch reconciliation re-sends or terminalizes after the dispatch budget                            | Worker recovery coordinator                |
| Worker crash after claim    | Lease expires; requeue only if no provider attempt started, otherwise `interrupted`                           | Automatic (bounded) or explicit user retry |
| Ambiguous provider outcome  | Never automatically replayed; operation finalized as `interrupted` with unknown usage preserved               | Explicit new generation                    |
| Abandoned attempt           | Reconciled to failed with `unknown` usage; late reported usage may enrich it idempotently                     | Automatic                                  |

## Administrative Workflows (P13)

### Administrative restriction mutation

```text
Admin session -> requireAdminActor (DB flag + restriction)
 -> advisory privileged lock -> lock target account
 -> reject self / final usable admin
 -> materialize expired active row if any
 -> insert or restore account_restrictions (+ revision)
 -> insert admin_audit_events (same transaction) -> commit
```

### Administrative dispatch reconciliation

```text
Admin session -> requireAdminActor -> load operation
 -> reject terminal / running / attempted / restricted
 -> idempotent enqueue of the existing operation row (P11 dispatch intent)
 -> record audit outcome (no provider call, no counter reset)
```

### Administrative payment verification

```text
Admin session -> requireAdminActor -> load canonical order
 -> P12 provider status sync (rate-limited; no transaction across the call)
 -> P12 payment state machine / activation
 -> persist reconciliation audit outcome
```
